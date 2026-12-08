# Changelog

## [1.0.4](https://github.com/minhvo99/natours-server/compare/v1.0.3...v1.0.4) (2026-12-08)


### Bug Fixes

* configure trusted proxy rate limiting on Vercel ([#37](https://github.com/minhvo99/natours-server/issues/37)) ([a2d6fc3](https://github.com/minhvo99/natours-server/commit/a2d6fc34f03f77054a2cb93500d85da0ef91d356))
* restrict review mutations to their authenticated author ([#32](https://github.com/minhvo99/natours-server/issues/32)) ([64d7e28](https://github.com/minhvo99/natours-server/commit/64d7e28fb73dfbacd6f7912c0fb2098d12e7db22))


### CI/CD

* disable scheduled Dependabot version updates ([#38](https://github.com/minhvo99/natours-server/issues/38)) ([fc9b2e8](https://github.com/minhvo99/natours-server/commit/fc9b2e80506f42febb6ce8d28dcdd7136f85dd82))

## [1.0.3](https://github.com/minhvo99/natours-server/compare/v1.0.2...v1.0.3) (2026-12-06)


### Bug Fixes

* honor severity threshold in Trivy SARIF scans ([#30](https://github.com/minhvo99/natours-server/issues/30)) ([1245c30](https://github.com/minhvo99/natours-server/commit/1245c301f1fa7e626021bc5484216378d80160e1))

## [1.0.2](https://github.com/minhvo99/natours-server/compare/v1.0.1...v1.0.2) (2026-12-06)


### Bug Fixes

* complete Mongoose 9 migration and secure profile updates ([4dfb8ad](https://github.com/minhvo99/natours-server/commit/4dfb8ad389ccf459dd8dbf454057f0d51a52dba1))
* upgrade bcryptjs using bundled types ([bef54cd](https://github.com/minhvo99/natours-server/commit/bef54cd63b3da77280e6c1e94a2d88c61166f63d))

## [1.0.1](https://github.com/minhvo99/natours-server/compare/v1.0.0...v1.0.1) (2026-12-06)


### CI/CD

* update CodeQL initialization action ([02805eb](https://github.com/minhvo99/natours-server/commit/02805eb19b76a7b2069b5a3d052c41ed4a8e5a80))

## 1.0.0 (2026-12-06)

### Features

- docs api ([5db3814](https://github.com/minhvo99/natours-server/commit/5db3814d0c4e7570b6c0370017889c6f1935f6fe))

### Bug Fixes

- constrain Vercel runtime to Node.js 22 ([#8](https://github.com/minhvo99/natours-server/issues/8)) ([5fb388f](https://github.com/minhvo99/natours-server/commit/5fb388fe66f26243f29fa0cbf820d630e6830753))
- restore Vercel routing and Swagger assets ([#9](https://github.com/minhvo99/natours-server/issues/9)) ([22a95f1](https://github.com/minhvo99/natours-server/commit/22a95f156fd5d4a1902dc460bf010336bd7a0c4b))
- winston logger ([1f484b1](https://github.com/minhvo99/natours-server/commit/1f484b16ddfa19f52de905c2580251aa8ca0747a))

### CI/CD

- migrate to verified Docker and GHCR publishing ([#11](https://github.com/minhvo99/natours-server/issues/11)) ([681c865](https://github.com/minhvo99/natours-server/commit/681c865fceba3f120b9bee52620681a1d10b64d9))
- separate build verification and Vercel production deployment ([#10](https://github.com/minhvo99/natours-server/issues/10)) ([2cd2d77](https://github.com/minhvo99/natours-server/commit/2cd2d7764797116f4f9c2e1ee39209b25abbddcf))
