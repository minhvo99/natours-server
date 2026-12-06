# Natours API

A REST API for tour discovery, accounts, reviews and departure bookings. Built with Node.js, TypeScript, Express 5 and MongoDB/Mongoose, with JWT authentication, Swagger documentation and Vitest tests.

## Getting started

### Requirements

-  Node.js **22.x, starting at 22.19.0**. `.nvmrc` pins the development version.
-  npm.
-  MongoDB Atlas with a database user and network access configured. Booking creation requires transactions: use a replica set or sharded cluster.
-  SMTP credentials for signup welcome emails and password reset emails. Google login also requires a Google OAuth client ID.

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

-  `src/docs/swagger.ts` contains the shared configuration and schemas.
-  `src/routes/*.route.ts` contain endpoint-level `@openapi` comments.
-  `swagger-jsdoc` reads TypeScript annotations in development and compiled JavaScript annotations after a build.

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

-  One booking reserves one seat. `startDate` must exactly match a future entry in the tour's `startDates`.
-  Customers send `tour` and `startDate`; their identity comes from the access token. Admin and lead-guide also provide `user` when booking for a customer.
-  The server takes `priceDiscount` when present, otherwise `price`. Clients cannot choose the price or initial payment state.
-  New bookings are unpaid and still reserve a seat. There is no automatic expiration or online payment integration.
-  Reservations use a MongoDB transaction and serialize writes on the tour. Full departures return 409.
-  Staff can update only a boolean `paid` field. To change the departure or owner, delete the booking and create another. Deleting releases the seat; it does not issue a refund.
-  Legacy bookings with missing/null `startDate` block new reservations for that tour with 409. Back up those records and assign verified departure dates directly in MongoDB before accepting new bookings. Historical prices, payment states and creation dates are not automatically migrated.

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

| Command                    | Purpose                                                     |
| -------------------------- | ----------------------------------------------------------- |
| `npm test`                 | Run Vitest unit and HTTP regression tests                   |
| `npm run test:services`    | Run service/repository tests with coverage                  |
| `npm run test:coverage`    | Run all Vitest tests with service/repository coverage       |
| `npm run test:integration` | Run booking integration tests against a MongoDB replica set |
| `npm run check:build`      | Smoke-test the compiled app and Swagger without a database  |
| `npm run build`            | Compile TypeScript and resolve aliases                      |
| `npm run lint`             | Run ESLint                                                  |

Services and controllers have colocated `.spec.ts` files; HTTP regression tests live in `tests/express.test.ts`. Coverage thresholds are **91% per file** for statements, branches, functions and lines in services and repositories. Reports are written to `coverage/`. Test files are excluded from the production build.

Run the booking integration suite with a test replica set URI:

```sh
TEST_MONGODB_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0' npm run test:integration
```

Without `TEST_MONGODB_URI`, the suite is skipped. With it, the suite creates a unique `natours_booking_test_*` database and drops that database afterward. The test user needs permission to create and drop a test database. Cases cover booking ownership, server pricing, payment permissions, concurrent last-seat reservations, rollback and seat release.

## CI/CD

GitHub Actions runs `.github/workflows/ci-cd.yml` with two jobs, `ci` and `cd` (`cd` requires `ci` to succeed):

1. **CI:** On PRs targeting `main`, install with `npm ci`, run Vitest with coverage, build TypeScript and smoke-test the compiled Swagger UI, JSON spec and browser assets. These checks use mocked database access and do not require production secrets.
2. **Pre-deploy (CI job):** When a PR is merged into `main`, repeat CI on its merge commit, pull Vercel production settings and build production artifacts with Vercel CLI. Include Swagger distribution files in the prebuilt function, verify its Node 22 runtime and smoke-test the bundled HTTP app before deployment. Archive the verified output and project metadata as a one-day GitHub artifact; exclude the pulled environment file.
3. **CD job:** Only after CI succeeds, download its artifact and deploy it without rebuilding and verify production Swagger status codes, content types and non-empty responses. Closed PRs without a merge do not deploy, and direct pushes to `main` do not trigger this workflow.

Production jobs run one at a time. A merged commit is skipped if `main` has already advanced before its deployment job starts. Vercel's automatic Git deployments are disabled in `vercel.json`, so they cannot deploy independently of CI. This workflow does not create preview deployments.

Configure these repository settings under **Settings → Secrets and variables → Actions**:

| Kind     | Name                | Value                                                                       |
| -------- | ------------------- | --------------------------------------------------------------------------- |
| Secret   | `VERCEL_TOKEN`      | Vercel deployment token authorized for the project/team                     |
| Variable | `VERCEL_ORG_ID`     | Vercel team ID                                                              |
| Variable | `VERCEL_PROJECT_ID` | Vercel project ID                                                           |
| Variable | `PRODUCTION_URL`    | Public production origin, such as `https://natours-server-brown.vercel.app` |

Application secrets remain in Vercel's **Production** environment. The deploy job uses the GitHub `production` environment; its approval rules, if configured, also apply. No credentials are needed by the PR CI job. To prevent merging a failing PR, require the CI check through GitHub branch protection.

You can run the smoke check locally after building:

```sh
npm run build
npm run check:build
node scripts/check-build.cjs https://natours-server-brown.vercel.app
```

The local check starts a temporary HTTP server without connecting to MongoDB. The URL form reads the existing server and never creates, updates or deletes data.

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

Winston logs to the console and locally to `logs/error.log`; when `VERCEL=1`, file logging is disabled. Development responses include readable messages and a stack-frame array without raw request bodies. Reset-password URL tokens are redacted in the centralized error log. HTTP request logging uses Morgan in development.
