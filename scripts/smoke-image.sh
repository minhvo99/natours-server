#!/usr/bin/env bash
set -euo pipefail

if (( $# == 0 )); then
   echo "Usage: $0 IMAGE [PLATFORM ...]" >&2
   exit 2
fi
image=$1
shift
if (( $# == 0 )); then
   set -- linux/amd64 linux/arm64
fi
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
container=
cleanup() {
   if [[ -n "$container" ]]; then
      docker logs "$container" >&2 || true
      docker rm -f "$container" >/dev/null || true
   fi
}
trap cleanup EXIT

for platform in "$@"; do
   # Classic Docker stores cannot replace a cached digest with another architecture.
   if [[ "$image" == ghcr.io/*@sha256:* ]]; then
      docker image rm "$image" >/dev/null 2>&1 || true
   fi
   # No env file or external network: check the shipped app without real services.
   container=$(docker run --detach --network none --platform "$platform" "$image")
   healthy=false
   for (( attempt=0; attempt<60; attempt++ )); do
      status=$(docker inspect --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' "$container")
      if [[ "$status" == 'running healthy' ]]; then
         healthy=true
         break
      fi
      if [[ "$status" != running* ]]; then
         break
      fi
      sleep 1
   done
   if [[ "$healthy" != true ]]; then
      echo "Container failed to become healthy on $platform: $status" >&2
      exit 1
   fi
   docker exec -i "$container" node - http://127.0.0.1:8080 < "$script_dir/check-build.cjs"
   docker exec -i "$container" node <<'NODE'
const assert = require('node:assert/strict');
const fs = require('node:fs');
async function check() {
   assert.match(process.versions.node, /^22\./, 'Production image must use Node.js 22');
   assert.notEqual(process.getuid(), 0, 'Container must run as nonroot');
   for (const path of ['.env', '/usr/local/lib/node_modules/npm', 'node_modules/typescript', 'node_modules/ts-node']) {
      assert.ok(!fs.existsSync(path), `${path} must be absent from the runtime image`);
   }
   require('pug').compileFile('dist/views/email/welcome.pug');
   for (const directory of ['publict/tours', 'publics/imgs', 'logs']) {
      const filename = `${directory}/.container-smoke-${process.pid}`;
      fs.writeFileSync(filename, 'smoke');
      fs.unlinkSync(filename);
   }
   const sharp = require('sharp');
   assert.ok((await sharp({ create: { width: 1, height: 1, channels: 3, background: '#fff' } }).jpeg().toBuffer()).length);
}
check().catch(error => { console.error(error); process.exitCode = 1; });
NODE
   docker rm -f "$container" >/dev/null
   container=
   echo "Production image passed smoke checks on $platform."
done
