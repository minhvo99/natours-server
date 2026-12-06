### Natours

### command build for windown

`"build": "del /q dist\\* && npx tsc"`

## Nodejs version

Node.js v22.19.0 (the version in `.nvmrc`). Run `nvm use` before installing dependencies.

Unit tests use Vitest: `npm test`.
Booking integration tests: `TEST_MONGODB_URI=<test-replica-set-uri> npm run test:integration`.

## Application layers

- `src/repositories/Base.repository.ts`: shared database CRUD and list queries; no HTTP objects.
- `src/services/<Feature>/<Feature>.service.ts`: feature logic in classes extending the base
  repository. AuthService inherits it through UserService. Controllers pass plain inputs to services
  and format the HTTP responses.
- `src/model/`: Mongoose collection schemas, validation and persistence hooks.
- `src/utils/`: shared helpers such as API filtering and async error forwarding.

Controllers and routes are classes with required constructor dependencies. `src/container.ts` is
the composition root: it creates services, injects them into controllers, then injects controllers
into routes. `src/index.ts` mounts the resulting router and error middleware. No controller or
route creates a service or uses a service singleton. Arrow handlers preserve `this` when Express
calls them; the error controller also receives its Winston logger through its constructor.

Each service has a colocated Vitest `.service.spec.ts`. Run `npm run test:services` for unit
coverage or `npm run test:coverage` to include HTTP regression tests. Coverage must reach **91% per
file** for statements, branches, functions and lines in every service and the base repository.
Reports are written to `coverage/`; tests are excluded from the production TypeScript build.

## ENV EXAMPLE

```
MONGODB_PASSWORD=
MONGODB_HOST=
MONGODB_DB=
MONGODB_USER=
CLUSTER=
PORT=
NODE_ENV=

JWT_SECRET_KEY=
JWT_EXPIRE_IN=
JWT_REFRESH_KEY=

JWT_COOKIE_EXPIRE_IN=

EMAIL_USERNAME=
EMAIL_PASSWORD=
EMAIL_HOST=
EMAIL_PORT=

GOOGLE_CLIENT_ID=
```

## API Documentation

### Swagger UI

Run `npm run dev`, then open [Swagger UI](http://localhost:8080/api-docs/).
If `PORT` is set, use that port instead of `8080`.
The [OpenAPI JSON](http://localhost:8080/api-docs.json) can also be imported into Postman.

Swagger configuration and shared schemas live in `src/docs/swagger.ts`.
Endpoint documentation is written in English as `@openapi` JSDoc comments next to
the handlers in `src/routes/*.route.ts`. `swagger-jsdoc` reads those annotations
from TypeScript during development and from the compiled JavaScript after a build.
All requests use `/api/v1` on the same server, so the docs also work after deployment.
Log in with `POST /log-in`, copy `accessToken`, then click **Authorize** and paste
the token without the `Bearer` prefix. Use **Try it out** to call an endpoint.
These requests use real data, including create, update and delete operations.

### Base URL

```
http://localhost:8080/api/v1
```

## Authentication

### Sign Up

**POST** `/sign-up`

Request body:

```json
{
   "name": "John Doe",
   "email": "john@example.com",
   "password": "password123",
   "passWordConfirm": "password123"
}
```

### Log In

**POST** `/log-in`

Request body:

```json
{
   "email": "john@example.com",
   "password": "password123"
}
```

### Google Login

**POST** `/google-login`

Request body:

```json
{
   "idToken": "google-oauth-token"
}
```

### Forgot Password

**POST** `/forgot-password`

Request body:

```json
{
   "email": "john@example.com"
}
```

### Reset Password

**PATCH** `/reset-password/:token`

Request body:

```json
{
   "password": "newPassword123",
   "passWordConfirm": "newPassword123"
}
```

### Change Password

**PATCH** `/change-password`
_Requires authentication_

Request body:

```json
{
   "passWordCurrent": "currentPassword",
   "password": "newPassword123",
   "passWordConfirm": "newPassword123"
}
```

### Active Account

**PATCH** `/active-account`
_Requires authentication and admin role_

Request body:

```json
{
   "email": "user@example.com"
}
```

## Tours

### Get All Tours

**GET** `/tour`

Query parameters:

-  `duration[lte]=5` - Filter by duration
-  `difficulty=difficult` - Filter by difficulty
-  `name=The Snow Adventurer` - Filter by name
-  `sort=price,ratingsAverage` - Sort results
-  `fields=name,price` - Select specific fields
-  `page=2&limit=4` - Pagination (`page` must be a positive integer; `limit` must be 1–100)

Tour responses return `imageCover` and `images` as paths such as
`/img/tours/banner-01.jpg`, relative to the API server origin. They are served
from `publict/tours`; image bytes are no longer embedded as base64 in JSON.
Database records continue to store filenames. Existing filenames must point to
files in that directory; missing files return 404.

### Get Tour by ID

**GET** `/tour/:id`

### Get Top 5 Cheap Tours

**GET** `/tour/top-5-cheap`

### Get Tour Statistics

**GET** `/tour/tour-stast`

### Get Monthly Plan

**GET** `/tour/monthly-plan/:year`
_Requires authentication (admin, lead-guide, guide)_

### Get Tours Within Distance

**GET** `/tour/tours-within/:distance/center/:latlng/unit/:unit`

Example: `/tour/tours-within/200/center/34.111745,-118.113491/unit/mi`

### Get Distances

**GET** `/tour/distances/:latlng/unit/:unit`

Example: `/tour/distances/34.111745,-118.113491/unit/mi`

### Create Tour

**POST** `/tour`
_Requires authentication (admin, lead-guide)_

Request body:

```json
{
   "name": "The Sea Explorer",
   "duration": 7,
   "maxGroupSize": 15,
   "difficulty": "medium",
   "ratingsQuantity": 6,
   "ratingsAverage": 4.5,
   "price": 497,
   "summary": "Exploring the jaw-dropping US east coast by foot and by boat",
   "description": "Test",
   "imageCover": "tour-2-cover.jpg",
   "images": ["tour-2-1.jpg", "tour-2-2.jpg", "tour-2-3.jpg"],
   "startDates": [
      "2021-06-19T09:00:00.000Z",
      "2021-07-20T09:00:00.000Z",
      "2021-08-18T09:00:00.000Z"
   ]
}
```

Prices must be finite and non-negative. Duration must be finite and positive;
`maxGroupSize` must be a positive integer. A non-null `priceDiscount` must be
finite, non-negative and strictly below `price`.

### Update Tour

**PATCH** `/tour/:id`
_Requires authentication (admin, lead-guide)_

Supports multipart/form-data for image uploads:

-  `imageCover` - Single cover image
-  `images` - Multiple tour images (max 3)

Each file is limited to 5 MiB; oversized files return 413. Invalid image data
returns 400. Cover and gallery images can be uploaded independently. Generated
JPEG files are saved to `publict/tours`, which is created if needed.
Failed updates remove only the new files from that request; existing images are
preserved. Public image responses allow embedding from a different origin.
Uploads require a writable, persistent filesystem. For containers, mount this
directory on a persistent volume; read-only/serverless deployments need external
image storage before enabling uploads.

JSON PATCH requests also work without files. Changes validate the complete tour,
including its stored price/discount pair. Concurrent changes return 409; reload
the tour before retrying. `_id`, `__v`, `createdAt`, `slug` and unknown fields
cannot be patched. Renaming a tour refreshes its slug. A zero rating average is accepted only when
`ratingsQuantity` is zero, including existing tours whose last review was removed.
Admin and lead-guide can update or delete hidden tours; public reads hide them.

Request body example:

```json
{
   "name": "Updated Tour Name",
   "price": 599
}
```

### Delete Tour

**DELETE** `/tour/:id`
_Requires authentication (admin, lead-guide)_

## Users

### Get All Users

**GET** `/user`
_Requires authentication (admin)_

### Get Current User

**GET** `/user/me`
_Requires authentication_

### Get User by ID

**GET** `/user/:id`
_Requires authentication (admin)_

### Update My Profile

**PATCH** `/user/update-profile`
_Requires authentication_

Supports multipart/form-data for photo upload:

-  `photo` - User profile photo

Request body:

```json
{
   "name": "Updated Name",
   "email": "newemail@example.com"
}
```

### Delete Me (Deactivate Account)

**DELETE** `/user/delete-me`
_Requires authentication_

## Reviews

### Get All Reviews

**GET** `/review`
_Requires authentication_

### Get Reviews for Specific Tour

**GET** `/tour/:id/reviews`
_Requires authentication_

### Get Review by ID

**GET** `/review/:id`
_Requires authentication_

### Create Review

**POST** `/review`
_Requires authentication (guest)_

**POST** `/tour/:id/reviews`
_Requires authentication (guest)_

Request body:

```json
{
   "review": "Amazing tour! Highly recommended.",
   "rating": 5
}
```

### Update Review

**PATCH** `/review/:id`
_Requires authentication (guest - own reviews only)_

Request body:

```json
{
   "review": "Updated review text",
   "rating": 4
}
```

### Delete Review

**DELETE** `/review/:id`
_Requires authentication (guest - own reviews only)_

## Bookings

### Get All Bookings

**GET** `/bookings`
_Requires authentication. Customers see only their own bookings; admin and lead-guide see all._

Supports the standard filter, sort, fields and pagination parameters. `page` must be a
positive integer; `limit` must be between 1 and 100.

### Get Booking by ID

**GET** `/bookings/:id`
_Requires authentication. Customers can read only their own bookings._

### Create Booking

**POST** `/bookings`
_Requires authentication._

Customer request body (one booking reserves one seat):

```json
{
   "tour": "tour-id",
   "startDate": "2035-06-19T09:00:00.000Z"
}
```

The date must exactly match a future entry in the tour's `startDates`. Admin and
lead-guide must also provide `user` to book for an existing active customer.
For other users the owner comes from their access token.

The server takes the tour's `priceDiscount` when present, otherwise `price`.
`price`, `paid`, `createdAt` and other fields cannot be supplied. New bookings
are unpaid. Unpaid bookings also reserve a seat until staff delete them; there
is no automatic expiry or online payment integration.

Each departure is limited to the tour's `maxGroupSize`. Full departures return
409. Reservations use a MongoDB transaction and a write on the tour to serialize
concurrent requests, so **MongoDB must be a replica set or a sharded cluster**
(MongoDB Atlas supports transactions). Standalone MongoDB is not supported for
creating bookings. No non-transactional fallback is used.

### Update Booking

**PATCH** `/bookings/:id`
_Requires authentication (admin, lead-guide)_

Only payment confirmation can be changed:

```json
{ "paid": true }
```

The updated document is returned in `data.booking`. To change the customer or
departure, staff must delete the old reservation and create a new one; creation
checks price and available seats again.

### Delete Booking

**DELETE** `/bookings/:id`
_Requires authentication (admin, lead-guide)_

Deleting a booking releases its seat. This does not issue a payment refund.

### Existing booking data

Before accepting more bookings for a tour, assign an actual departure date to
each of its old bookings where `startDate` is missing or null. The API returns
409 while such bookings exist, because their reserved seats cannot be allocated
to a departure safely. Back up the data and make these assignments directly in
MongoDB after checking the real reservation; do not guess a date or delete paid
bookings to bypass the check.

Existing `paid` values, prices and creation dates are not rewritten. Review old
records against payment/reservation records; incorrect historical creation dates
cannot be recovered from the old default alone.

### Booking tests

```sh
npm test
TEST_MONGODB_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0' npm run test:integration
```

`npm test` runs the unit and HTTP tests. `npm run test:integration` runs the
booking tests against MongoDB. Without `TEST_MONGODB_URI`, integration tests are skipped. With it, tests
use a new, uniquely named `natours_booking_test_*` database and drop only that
database afterward. Use a test replica set. Tests cover customer access, server
pricing, staff operations, validation, legacy data, and concurrent last-seat
reservations. No extra test dependency is required.

## Example Requests

```http
### Get all tours with filters
GET http://localhost:8080/api/v1/tour?duration[lte]=5&difficulty=difficult

### Get tours by name
GET http://localhost:8080/api/v1/tour?name=The Snow Adventurer

### Get sorted tours
GET http://localhost:8080/api/v1/tour?sort=price,ratingsAverage

### Get specific fields only
GET http://localhost:8080/api/v1/tour?fields=name,price

### Pagination
GET http://localhost:8080/api/v1/tour?page=2&limit=4

### Get top 5 cheap tours
GET http://localhost:8080/api/v1/tour/top-5-cheap

### Get tour statistics
GET http://localhost:8080/api/v1/tour/tour-stast

### Get monthly plan
GET http://localhost:8080/api/v1/tour/monthly-plan/2021

### Delete tour
DELETE http://localhost:8080/api/v1/tour/66e01edbb827da77d259c699
```

## Authentication Headers

For protected routes, include the JWT token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

## User Roles

-  **admin**: Full access to all resources
-  **lead-guide**: Can manage tours and bookings
-  **guide**: Can view tours and monthly plans
-  **guest**: Can create reviews, book tours, and read their own bookings

## Error Responses

All errors follow this format:

```json
{
   "status": "error",
   "message": "Error description"
}
```

Common HTTP status codes:

-  `400`: Bad Request
-  `401`: Unauthorized
-  `403`: Forbidden
-  `404`: Not Found
-  `500`: Internal Server Error
