const { mkdirSync, copyFileSync } = require('node:fs');
const { join } = require('node:path');
const source = require('swagger-ui-dist').getAbsoluteFSPath();
const target = join(__dirname, '../public/api-docs');
mkdirSync(target, { recursive: true });
for (const file of [
   'swagger-ui.css',
   'swagger-ui-bundle.js',
   'swagger-ui-standalone-preset.js',
   'favicon-16x16.png',
   'favicon-32x32.png',
   'oauth2-redirect.html',
]) {
   copyFileSync(join(source, file), join(target, file));
}
