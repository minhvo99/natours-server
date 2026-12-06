const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/cd.yml'), 'utf8');
const image = `ghcr.io/example/repo@sha256:${'a'.repeat(64)}`;

// Execute the actual workflow commands so the tests cannot drift from the YAML.
function stepRun(marker) {
   assert.ok(workflow.includes(marker), `Missing workflow step ${marker}`);
   const section = workflow.slice(workflow.indexOf(marker));
   const match = section.match(/^([ ]+)run: \|\n((?:\1 {3}.*\n|\n)+)/m);
   assert.ok(match, `Missing shell commands for ${marker}`);
   return match[2].replace(new RegExp(`^${match[1]}   `, 'gm'), '');
}

function fixture(t, overrides = {}) {
   const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'natours-cicd-'));
   t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
   fs.writeFileSync(path.join(directory, 'package.json'), '{"version":"1.0.0"}');
   const log = path.join(directory, 'commands');
   const output = path.join(directory, 'output');
   fs.writeFileSync(log, '');
   fs.writeFileSync(output, '');
   for (const command of ['gh', 'cosign', 'docker']) {
      fs.writeFileSync(
         path.join(directory, command),
         `#!/bin/sh
printf '%s\\n' '${command} '"$*" >> "$COMMAND_LOG"
[ "$FAIL_COMMAND" = '${command}' ] && exit 1
case '${command} '"$*" in
   'gh api '*commits/main*) echo "$LATEST";;
   'gh api '*pulls*) echo "$MERGED_SHA";;
   'gh api '*releases*) echo "$RELEASE_TAGS";;
   'gh api '*commits/v1.0.0*) echo "$TAG_SHA";;
   'docker buildx imagetools inspect '*) echo "$SBOM";;
esac
exit 0
`,
         { mode: 0o755 },
      );
   }
   const env = {
      ...process.env,
      PATH: `${directory}:${process.env.PATH}`,
      GITHUB_REPOSITORY: 'example/repo',
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: path.join(directory, 'summary'),
      COMMAND_LOG: log,
      SOURCE_SHA: 'release',
      MERGED_SHA: 'release',
      LATEST: 'release',
      RELEASE_TAGS: 'v1.0.0',
      TAG_SHA: 'release',
      IMAGE: image,
      NAME: 'ghcr.io/example/repo',
      VERSION: '1.0.0',
      SBOM: '{"linux/amd64":{"SPDX":{"spdxVersion":"SPDX-2.3"}}}',
      FAIL_COMMAND: '',
      ...overrides,
   };
   return {
      run: (script) =>
         spawnSync('bash', ['-e', '-u', '-o', 'pipefail', '-c', script], {
            cwd: directory,
            env,
            encoding: 'utf8',
         }),
      output: () => fs.readFileSync(output, 'utf8'),
      commands: () => fs.readFileSync(log, 'utf8'),
   };
}

test('CD retains pending releases and grants the merged-PR lookup read permission', () => {
   assert.match(workflow.split('jobs:')[0], /queue: max/);
   const context = workflow.split('   context:\n')[1].split('   release-please:\n')[0];
   assert.match(context, /pull-requests: read/);
});

test('a superseded merged release stays eligible for publication', (t) => {
   const f = fixture(t, { LATEST: 'newer' });
   assert.equal(f.run(stepRun('- id: commit')).status, 0);
   assert.equal(f.output(), 'merged=true\n');
});

test('a direct push is ineligible; a failed PR lookup fails closed', (t) => {
   const f = fixture(t, { MERGED_SHA: '' });
   assert.equal(f.run(stepRun('- id: commit')).status, 0);
   assert.equal(f.output(), '');
   const failed = fixture(t, { FAIL_COMMAND: 'gh' });
   assert.notEqual(failed.run(stepRun('- id: commit')).status, 0);
});

test('release version survives a rerun, but never uses another commit tag', (t) => {
   const f = fixture(t);
   assert.equal(f.run(stepRun('id: version')).status, 0);
   assert.equal(f.output(), 'version=1.0.0\n');
   const other = fixture(t, { TAG_SHA: 'another-commit' });
   assert.equal(other.run(stepRun('id: version')).status, 0);
   assert.equal(other.output(), '');
   const failed = fixture(t, { FAIL_COMMAND: 'gh' });
   assert.notEqual(failed.run(stepRun('id: version')).status, 0);
});

test('a superseded release publishes version tags without moving latest', (t) => {
   const f = fixture(t, { LATEST: 'newer' });
   assert.equal(f.run(stepRun('- name: Promote the verified digest')).status, 0);
   assert.match(f.commands(), /--tag ghcr.io\/example\/repo:v1.0.0/);
   assert.match(f.commands(), /--tag ghcr.io\/example\/repo:1.0.0/);
   assert.doesNotMatch(f.commands(), /--tag ghcr.io\/example\/repo:latest/);
});

test('only the main tip promotes latest, including ordinary commits', (t) => {
   const f = fixture(t, { VERSION: '' });
   assert.equal(f.run(stepRun('- name: Promote the verified digest')).status, 0);
   assert.match(f.commands(), /--tag ghcr.io\/example\/repo:latest/);
   const stale = fixture(t, { VERSION: '', LATEST: 'newer' });
   assert.equal(stale.run(stepRun('- name: Promote the verified digest')).status, 0);
   assert.doesNotMatch(stale.commands(), /docker/);
});

const verify = `bash '${path.join(root, 'scripts/verify-image.sh')}'`;
test('image verification requires the exact issuer, workflow, repository and SBOM', (t) => {
   const f = fixture(t);
   assert.equal(f.run(`${verify} '${image}'`).status, 0);
   assert.match(
      f.commands(),
      /--certificate-identity https:\/\/github.com\/example\/repo\/\.github\/workflows\/reusable-docker.yml@refs\/heads\/main/,
   );
   assert.match(
      f.commands(),
      /--certificate-oidc-issuer https:\/\/token.actions.githubusercontent.com/,
   );
   assert.match(
      f.commands(),
      /--repo example\/repo --signer-workflow example\/repo\/\.github\/workflows\/reusable-docker.yml --source-ref refs\/heads\/main --deny-self-hosted-runners/,
   );
});

for (const invalid of [
   'ghcr.io/example/repo:latest',
   'ghcr.io/example/repo@sha256:bad',
   image.replace('example/repo', 'foreign/repo'),
]) {
   test(`image verification rejects ${invalid} before invoking tools`, (t) => {
      const f = fixture(t);
      assert.notEqual(f.run(`${verify} '${invalid}'`).status, 0);
      assert.equal(f.commands(), '');
   });
}

for (const command of ['cosign', 'gh', 'docker']) {
   test(`image verification fails closed when ${command} fails`, (t) => {
      const f = fixture(t, { FAIL_COMMAND: command });
      assert.notEqual(f.run(`${verify} '${image}'`).status, 0);
      if (command === 'cosign') assert.doesNotMatch(f.commands(), /gh attestation/);
      if (command === 'gh') assert.doesNotMatch(f.commands(), /^docker /m);
   });
}

test('image verification rejects missing SBOM', (t) => {
   const f = fixture(t, { SBOM: '{}' });
   assert.notEqual(f.run(`${verify} '${image}'`).status, 0);
});
