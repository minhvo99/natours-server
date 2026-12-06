# Natours API

A REST API for tour discovery, accounts, reviews and departure bookings. Built with Node.js, TypeScript, Express 5 and MongoDB/Mongoose, with JWT authentication, Swagger documentation and Vitest tests.

## Getting started

### Requirements

- Node.js **22.x, starting at 22.19.0**. `.nvmrc` pins the development version.
- npm.
- MongoDB Atlas with a database user and network access configured. Booking creation requires transactions: use a replica set or sharded cluster.
- SMTP credentials for signup welcome emails and password reset emails. Google login also requires a Google OAuth client ID.

### Install and run

```sh
nvm use
npm ci
```

Create a `.env` file in the repository root using the configuration below, then start development mode:

```sh
npm run dev
```

The default port is `8080`:

| Resource     | URL                                   |
| ------------ | ------------------------------------- |
| API base     | <http://localhost:8080/api/v1>        |
| Swagger UI   | <http://localhost:8080/api-docs/>     |
| OpenAPI JSON | <http://localhost:8080/api-docs.json> |

Use your configured `PORT` if different. Run commands from the repository root; upload directories are relative to that directory.

## Configuration

```dotenv
NODE_ENV=development
PORT=8080
FRONTEND_URL=http://localhost:4200

MONGODB_HOST=cluster0.example.mongodb.net
MONGODB_DB=natours
MONGODB_USER=your-database-user
MONGODB_PASSWORD=your-database-password
CLUSTER=Cluster0

JWT_SECRET_KEY=replace-with-a-long-random-access-token-secret
JWT_EXPIRE_IN=1h
JWT_REFRESH_KEY=replace-with-a-different-long-random-refresh-token-secret
JWT_REFRESH_KEY_EXPIRE_IN=7d

EMAIL_HOST=your-smtp-host
EMAIL_PORT=587
EMAIL_USERNAME=your-smtp-user
EMAIL_PASSWORD=your-smtp-password
EMAIL_FROM="<noreply@example.com>"

GOOGLE_CLIENT_ID=your-google-oauth-client-id
```

MongoDB connection settings are separate fields, rather than a full URI. `MONGODB_HOST` is the SRV hostname without `mongodb+srv://`; the application encodes the password when constructing the URI. `TEST_MONGODB_URI` is a separate setting used only by the booking integration tests.

Set `NODE_ENV` explicitly to `development` or `production` for error handling. Access tokens default to `1h`, refresh tokens to `7d`, and the frontend origin to `http://localhost:4200` when those settings are omitted. Authentication returns both tokens; there is currently no refresh-token endpoint.

Signup saves the account before sending its welcome email. An email failure can therefore leave a saved account even when signup returns an error. Use working SMTP settings or a test mail service when trying signup.

## API documentation

Swagger is the endpoint reference for request bodies, responses and access rules. Documentation is written in English:

- `src/docs/swagger.ts` contains the shared configuration and schemas.
- `src/routes/*.route.ts` contain endpoint-level `@openapi` comments.
- `swagger-jsdoc` reads TypeScript annotations in development and compiled JavaScript annotations after a build.

Swagger uses `/api/v1` on the same server. Log in, copy `accessToken`, click **Authorize**, and paste the token without the `Bearer` prefix. **Try it out** sends real requests, including writes and deletes.

| Area     | Main endpoints                                                      | Access overview                                                                                   |
| -------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Auth     | `/sign-up`, `/log-in`, `/google-login`, password routes             | Public login/signup; password changes require authentication; account reactivation requires admin |
| Users    | `/user`, `/user/me`, `/user/update-profile`, `/user/delete-me`      | Admin user lookup; authenticated profile access and deactivation                                  |
| Tours    | `/tour`, `/tour/top-5-cheap`, `/tour/tour-stast`, location searches | Public reads; admin/lead-guide writes; monthly plans also allow guide                             |
| Reviews  | `/review`, `/tour/:id/reviews`                                      | Authenticated reads; guest role required for writes                                               |
| Bookings | `/bookings`, `/bookings/:id`                                        | Authenticated creation; customer reads scoped to their account; admin/lead-guide manage bookings  |

### Example requests

Create an account with SMTP configured:

```sh
curl -X POST http://localhost:8080/api/v1/sign-up \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test User","email":"test@example.com","password":"ExamplePassword123!","passWordConfirm":"ExamplePassword123!"}'
```

The confirmation field is named **`passWordConfirm`**, including its capitalization. JSON bodies must not contain trailing commas.

Log in:

```sh
curl -X POST http://localhost:8080/api/v1/log-in \
  -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","password":"ExamplePassword123!"}'
```

For protected endpoints, send `Authorization: Bearer <accessToken>`.

Tour and booking lists support filters, sorting, field selection and pagination:

```sh
curl --get http://localhost:8080/api/v1/tour \
  --data-urlencode 'price[lte]=600' \
  --data-urlencode 'sort=price,-ratingsAverage' \
  --data-urlencode 'fields=name,price,ratingsAverage' \
  --data-urlencode 'page=1' \
  --data-urlencode 'limit=10'
```

`page` must be a positive integer and `limit` must be between 1 and 100. `/api` requests are limited to 100 requests per IP per hour; exceeding the limit returns HTTP 429 as plain text.

### Booking behavior

- One booking reserves one seat. `startDate` must exactly match a future entry in the tour's `startDates`.
- Customers send `tour` and `startDate`; their identity comes from the access token. Admin and lead-guide also provide `user` when booking for a customer.
- The server takes `priceDiscount` when present, otherwise `price`. Clients cannot choose the price or initial payment state.
- New bookings are unpaid and still reserve a seat. There is no automatic expiration or online payment integration.
- Reservations use a MongoDB transaction and serialize writes on the tour. Full departures return 409.
- Staff can update only a boolean `paid` field. To change the departure or owner, delete the booking and create another. Deleting releases the seat; it does not issue a refund.
- Legacy bookings with missing/null `startDate` block new reservations for that tour with 409. Back up those records and assign verified departure dates directly in MongoDB before accepting new bookings. Historical prices, payment states and creation dates are not automatically migrated.

## Project structure

```text
src/
├── container.ts         # Creates and wires services, controllers and routes
├── index.ts             # Express middleware, Swagger, route mounting and app export
├── server.ts            # HTTP listener and process error handlers
├── configs/             # MongoDB connection configuration
├── controllers/         # Class-based HTTP handlers and error responses
├── repositories/        # BaseRepository: shared database CRUD and list queries
├── services/            # Auth, User, Tour, Review and Booking business logic
├── model/               # Mongoose collection schemas, validation and hooks
├── routes/              # Class-based routers and OpenAPI comments
├── docs/                # Swagger configuration and shared schemas
├── middlewares/         # Shared HTTP/data transformations
├── logger/              # Winston configuration
├── utils/               # Filtering, JWT, email, errors and async helpers
└── views/email/         # Pug email templates
```

Controllers receive services through their constructors; routes receive controllers. `container.ts` is the composition root. Controllers format HTTP responses and forward errors; repositories and services take plain inputs rather than Express request/response objects.

Feature services extend `BaseRepository`; `AuthService` inherits it through `UserService`. Models own schema validation and persistence hooks. Shared helpers belong in `utils/`. Arrow handlers preserve `this` when passed to Express. `ErrorController` also receives its Winston logger through its constructor.

## Testing

| Command                    | Purpose                                                       |
| -------------------------- | ------------------------------------------------------------- |
| `npm test`                 | Run Vitest unit and HTTP regression tests                     |
| `npm run test:services`    | Run service/repository tests with coverage                    |
| `npm run test:coverage`    | Run all Vitest tests with service/repository coverage         |
| `npm run test:cicd`        | Test release eligibility, version tags and image verification |
| `npm run test:integration` | Run booking integration tests against a MongoDB replica set   |
| `npm run check:build`      | Smoke-test the compiled app and Swagger without a database    |
| `npm run build`            | Compile TypeScript and resolve aliases                        |
| `npm run typecheck`        | Check TypeScript without generating output                    |
| `npm run format:check`     | Check repository formatting                                   |
| `npm run lint`             | Run ESLint                                                    |

Services and controllers have colocated `.spec.ts` files; HTTP regression tests live in `tests/express.test.ts`. Coverage thresholds are **91% per file** for statements, branches, functions and lines in services and repositories. Reports are written to `coverage/`. Test files are excluded from the production build.

Run the booking integration suite with a test replica set URI:

```sh
TEST_MONGODB_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0' npm run test:integration
```

Without `TEST_MONGODB_URI`, the suite is skipped. With it, the suite creates a unique `natours_booking_test_*` database and drops that database afterward. The test user needs permission to create and drop a test database. Cases cover booking ownership, server pricing, payment permissions, concurrent last-seat reservations, rollback and seat release.

## Docker and GHCR

The container pipeline follows the structure of [CI-CD-Beginner](https://github.com/taovietducofficial/CI-CD-Beginner/tree/cf457b98f332fd1096173c315b11714973d2ec71), adapted to Natours and its supported Node 22 runtime.

### Build and test locally

```sh
docker build -t natours:local .
platform=$(docker image inspect natours:local --format '{{.Os}}/{{.Architecture}}')
bash scripts/smoke-image.sh natours:local "$platform"
```

The multi-stage Dockerfile pins Node 22 by digest, compiles TypeScript, copies email templates and keeps production dependencies in the final image. It runs as the nonroot `node` user, upgrades runtime OS packages and removes npm/build tools from the runtime. No `.env`, keys, development dependencies or local credentials are copied into the image.

Smoke checks run with no external network or credentials. They verify process health, Swagger HTML/spec/assets, Sharp JPEG generation, Pug templates, nonroot execution and writable upload/log directories. Liveness uses `/api-docs.json`; it does not prove MongoDB or SMTP is reachable.

Run the app with your own environment settings:

```sh
docker run --rm --name natours -p 8080:8080 \
  --env-file .env -e NODE_ENV=production \
  -v natours-tours:/app/publict/tours \
  -v natours-profiles:/app/publics/imgs \
  -v natours-logs:/app/logs \
  natours:local
```

`NODE_ENV=production` explicitly overrides the development value in the example `.env`. Named volumes keep uploaded images and local logs across container replacement. MongoDB remains an external service; transaction support is still required for bookings.

## CI/CD

CI and CD are separate workflows, with reusable quality and Docker workflows:

| File                                     | Responsibility                                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci.yml`               | PR title, quality gate, CodeQL, dependency review, Trivy filesystem scan, Zizmor and container smoke checks |
| `.github/workflows/reusable-node-ci.yml` | Node 22.19.0 and latest 22.x: lint, formatting, typecheck, Vitest coverage, build and compiled smoke checks |
| `.github/workflows/cd.yml`               | Merged-main guard, release-please, quality gate, image publishing and independent verification              |
| `.github/workflows/reusable-docker.yml`  | Multi-platform build, smoke tests, image scans, attestations, signing and verified tags                     |

```mermaid
flowchart LR
  PR[Pull request] --> CI[Quality and security checks]
  Merge[PR merged into main] --> Release[Release management]
  Merge --> Quality[Reusable quality gate]
  Release --> Build[Build amd64 and arm64]
  Quality --> Build
  Build --> Scan[Smoke tests and image scans]
  Scan --> Sign[Provenance and keyless signing]
  Sign --> Verify[Verify signature, provenance and SBOM]
  Verify --> GHCR[Publish verified GHCR tags]
```

### CI gates

PRs targeting `main` and pushes to other branches run CI. PR title edits rerun the title check; titles must use Conventional Commits such as `feat:`, `fix:`, `refactor:`, `test:` or `ci:`. Coverage reports are retained for seven days, and per-file thresholds remain 91%. ESLint errors block CI; existing warnings remain visible.

[Vitest Coverage Report](https://github.com/marketplace/actions/vitest-coverage-report) displays coverage totals in each Node job summary, including failed test runs that produced coverage. After CI completes, `.github/workflows/coverage-report.yml` downloads the latest Node 22 artifact from that exact run/attempt and updates one PR comment. Both reporters use `file-coverage-mode: changes`; per-file metrics and uncovered lines are limited to files changed in the PR, and are shown when PR context is available. This separate workflow supports fork PRs and bot-created release PRs while test jobs keep read-only permissions. It checks out trusted default-branch code, reads the reports as data and never installs dependencies or executes PR code. The comment workflow becomes active once it is merged into the default branch; report display uses the thresholds defined there. Failed checks before test execution produce no coverage comment.

CodeQL analyzes JavaScript/TypeScript. Dependency review rejects newly introduced high-severity vulnerabilities. Trivy scans the lockfile, including development dependencies, and blocks fixable HIGH/CRITICAL issues. Zizmor audits the workflows. PR container checks build and run an amd64 image without publishing it or using production secrets.

### Build and publish

A push to `main` starts CD, whose first job checks GitHub for an associated merged PR with that exact merge commit. Direct commits without a merged PR are skipped. CD queues up to 100 pending runs so closely spaced merges retain their release images. Every merged commit remains eligible for SHA/version tags; only the current main tip may promote `latest`. This keeps publication restricted to merged PRs, including PRs from forks, without granting write credentials to PR-triggered workflows. The same source commit is used by quality checks, release metadata and the Docker build.

After quality and release management succeed, the pipeline:

1. Builds and pushes an amd64/arm64 index with BuildKit SBOM and provenance, initially tagged by commit SHA.
2. Runs smoke checks on both platforms and scans each registry platform for fixable HIGH/CRITICAL vulnerabilities. A failing scan prevents signing and promotion.
3. Adds GitHub build provenance and signs the immutable index digest with keyless Cosign.
4. Verifies the exact repository, trusted reusable workflow on `main`, GitHub OIDC issuer, hosted-runner provenance and attached SPDX SBOM.
5. Publishes `latest` and any release version tags only after verification succeeds. The image digest is written to the job summary.

Separate jobs verify the published digest and rebuild amd64 without cache to compare its platform manifest. Both checks must pass before `latest` and version tags are promoted. The Docker base digest and runtime Debian snapshot pin build inputs; package-manager logs are removed so build-time timestamps do not change layer contents.

Use the immutable `ghcr.io/minhvo99/natours-server@sha256:...` reference from the job summary when consuming an image. GitHub packages may initially be private; authenticate to GHCR with package-read access when needed. Tags are conveniences, not verification inputs.

### Release and repository configuration

Publishing uses the workflow's `GITHUB_TOKEN`, scoped package/attestation permissions and GitHub OIDC. It does not require `VERCEL_TOKEN`, registry passwords or signing keys. Dependabot checks npm, Actions and the Docker base weekly. Third-party Actions are pinned by commit SHA.

Release-please manages version/changelog PRs and GitHub releases through `release-please-config.json` and `.release-please-manifest.json`. Repository Actions settings must allow Actions to create pull requests. Bot-created release PRs explicitly dispatch the CI-only workflow, because events created with `GITHUB_TOKEN` normally do not start another run. Only a subsequent human merge into `main` can start CD.

`.github/CODEOWNERS` assigns project ownership. `.github/rulesets/main-branch-protection.json` defines PR-only changes, linear history, deletion/force-push protection and required CI checks. Import it through repository ruleset settings after confirming check names; storing the file alone does not activate a GitHub ruleset.

**Current scope:** build, scan, verify and publish images to GHCR. There is no container server yet, so no staging/production deployment job or placeholder deploy command is included. The existing Vercel service is left running; automatic Vercel Git deployments remain disabled. Add a concrete deployment target and production approval gate when hosting is available.

To verify an image yourself, install Cosign, GitHub CLI, Docker/buildx and jq; authenticate to GitHub/GHCR, then run:

```sh
export GITHUB_REPOSITORY=minhvo99/natours-server
bash scripts/verify-image.sh 'ghcr.io/minhvo99/natours-server@sha256:REPLACE_WITH_DIGEST'
```

## Build and production startup

```sh
npm run build
node -e "require('node:fs').cpSync('src/views', 'dist/views', { recursive: true })"
NODE_ENV=production node dist/server.js
```

The current build compiles TypeScript but does not copy Pug templates; copy `src/views` to `dist/views` for compiled email delivery. Set `NODE_ENV=production` in the shell or hosting environment. The command above uses POSIX shell syntax.

Use `dist/server.js` for a standalone production HTTP listener. `dist/index.js` exports the app and intentionally does not listen when `NODE_ENV=production`; the existing `start`/`start:prod` scripts target that app entry point. Current npm build scripts use Unix-style shell commands.

`vercel.json` sets the build command, `dist` output and production environment. The Express function explicitly includes `node_modules/swagger-ui-dist/**` so Swagger can serve its browser assets from the deployment bundle. Vercel routes requests to the Express app automatically; do not rewrite every request to `/dist/index.js`, because that replaces the URL Express receives. Configure the required environment variables in the hosting project and include email templates in the deployment artifact if email routes are used.

### Images and logs

Tour responses expose `/img/tours/<filename>` paths. Stored filenames must correspond to files in `publict/tours`. Tour PATCH accepts one `imageCover` and up to three `images`, at most 5 MiB each; Sharp writes resized JPEGs. Nested location updates should use JSON rather than multipart form fields. Failed updates remove newly written files from that request. Concurrent tour changes return 409.

Tour uploads require a writable, persistent filesystem. Serverless deployments need external image storage for durable uploads. Profile photo processing writes to `publics/imgs`, which must exist and be writable.

When `VERCEL=1`, Express trusts one proxy hop and rate limiting uses Vercel's `X-Forwarded-For` header. `Forwarded` is intentionally ignored; only its diagnostic check is disabled on Vercel. The default IPv6 subnet handling and other rate-limit validations remain enabled. Direct local/Docker hosting does not trust proxy headers; do not set `VERCEL=1` for a directly exposed container. See [Vercel's request-header guarantees](https://vercel.com/docs/headers/request-headers#x-forwarded-for).

Winston logs to the console and locally to `logs/error.log`; when `VERCEL=1`, file logging is disabled. Development responses include readable messages and a stack-frame array without raw request bodies. Reset-password URL tokens are redacted in the centralized error log. HTTP request logging uses Morgan in development.
