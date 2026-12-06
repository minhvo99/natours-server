const assert = require('node:assert/strict');
const { resolve } = require('node:path');

async function check(base) {
   for (const [path, type] of [
      ['/api-docs/', /text\/html/],
      ['/api-docs/swagger-ui.css', /text\/css/],
      ['/api-docs/swagger-ui-bundle.js', /javascript/],
      ['/api-docs/swagger-ui-standalone-preset.js', /javascript/],
      ['/api-docs/swagger-ui-init.js', /javascript/],
      ['/api-docs.json', /application\/json/],
   ]) {
      const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(20000) });
      assert.equal(response.status, 200, `${path}: unexpected HTTP status`);
      assert.match(response.headers.get('content-type') || '', type, `${path}: wrong MIME type`);
      if (path === '/api-docs.json') {
         const spec = await response.json();
         assert.match(spec.openapi, /^3\./);
         assert.ok(Object.keys(spec.paths).length > 0, 'OpenAPI paths are missing');
      } else {
         assert.ok((await response.arrayBuffer()).byteLength > 0, `${path}: empty response`);
      }
   }
   console.log('Swagger HTML, spec and browser assets passed smoke checks.');
}

async function main() {
   if (process.argv[2]) return check(process.argv[2]);
   process.env.NODE_ENV = 'production';
   process.env.VERCEL = '1';
   // Check the compiled HTTP app without connecting CI to a real database.
   const root = resolve(__dirname, '..', process.env.BUILD_ROOT || '.');
   require(resolve(root, 'dist/configs/database.config')).default.connect = async () => {};
   const app = require(resolve(root, 'dist/index')).default;
   const server = await new Promise((resolve, reject) => {
      const listening = app.listen(0, '127.0.0.1', (error) =>
         error ? reject(error) : resolve(listening),
      );
   });
   try {
      await check(`http://127.0.0.1:${server.address().port}`);
   } finally {
      await new Promise((resolve, reject) =>
         server.close((error) => (error ? reject(error) : resolve())),
      );
   }
}

main().catch((error) => {
   console.error(error.message);
   process.exitCode = 1;
});
