require('ts-node/register/transpile-only');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const mongoose = require('mongoose');

test(
   'booking API with a MongoDB replica set',
   {
      skip: !process.env.TEST_MONGODB_URI && 'Set TEST_MONGODB_URI to a test replica set',
      timeout: 60000,
   },
   async (t) => {
      process.env.NODE_ENV = 'production';
      process.env.JWT_SECRET_KEY = 'booking-integration-test-secret';
      const jwt = require('jsonwebtoken');
      const Booking = require('../src/model/Booking.model').default;
      const Tour = require('../src/model/Tour.model').default;
      const User = require('../src/model/User.model').default;
      const Review = require('../src/model/Review.model').default;
      const dbName = `natours_booking_test_${randomUUID().replaceAll('-', '')}`;
      await mongoose.connect(process.env.TEST_MONGODB_URI, {
         dbName,
         serverSelectionTimeoutMS: 5000,
      });
      let server;
      t.after(async () => {
         try {
            if (server)
               await new Promise((resolve, reject) =>
                  server.close((error) => (error ? reject(error) : resolve())),
               );
            await mongoose.connection.dropDatabase();
         } finally {
            await mongoose.disconnect();
         }
      });
      const hello = await mongoose.connection.db.admin().command({ hello: 1 });
      assert.ok(
         hello.setName || hello.msg === 'isdbgrid',
         'TEST_MONGODB_URI must point to a replica set or sharded cluster',
      );
      await Promise.all([Booking.init(), Tour.init(), User.init(), Review.init()]);
      const [guest, other, admin, leadGuide] = await User.create(
         ['guest', 'guest', 'admin', 'lead-guide'].map((role, i) => ({
            name: `Booking user ${i}`,
            email: `booking${i}@example.com`,
            role,
            password: 'test-password',
            passWordConfirm: 'test-password',
         })),
      );
      const startDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      const nextDate = new Date(Date.parse(startDate) + 30 * 24 * 60 * 60 * 1000).toISOString();
      const makeTour = (name, maxGroupSize = 15, overrides = {}) =>
         Tour.create({
            name,
            maxGroupSize,
            duration: 7,
            difficulty: 'easy',
            price: 497,
            priceDiscount: 450,
            summary: 'Integration test tour',
            description: 'Integration test description',
            imageCover: 'banner-01.jpg',
            startDates: [startDate, nextDate],
            startLocation: { type: 'Point', coordinates: [106.7, 10.8] },
            ...overrides,
         });
      await t.test(
         'review save, update and delete hooks keep tour rating summaries current',
         async () => {
            const tour = await makeTour('Model hooks regression tour');
            const review = await Review.create({
               review: 'A migration regression review',
               rating: 5,
               tour: tour._id,
               user: guest._id,
            });
            const readTour = () => Tour.findById(tour._id).populate('reviews');
            let stored = await readTour();
            assert.equal(stored.ratingsQuantity, 1);
            assert.equal(stored.ratingsAverage, 5);
            assert.equal(stored.reviews.length, 1);
            const populated = await Review.findById(review._id);
            assert.equal(populated.user.name, guest.name);
            assert.equal(populated.__v, undefined);

            const updated = await Review.findByIdAndUpdate(
               review._id,
               { rating: 3 },
               { returnDocument: 'after', runValidators: true },
            );
            assert.equal(updated.rating, 3);
            stored = await readTour();
            assert.equal(stored.ratingsAverage, 3);
            await Review.findByIdAndDelete(review._id);
            stored = await readTour();
            assert.equal(stored.ratingsQuantity, 0);
            assert.equal(stored.ratingsAverage, 0);
            assert.equal(stored.reviews.length, 0);
            await stored.validate();
         },
      );

      // Exercise the actual app middleware without opening its configured production database.
      require('../src/configs/database.config').default.connect = async () => {};
      const app = require('../src/index').default;
      server = await new Promise((resolve, reject) => {
         const listening = app.listen(0, '127.0.0.1', (error) =>
            error ? reject(error) : resolve(listening),
         );
      });
      const base = `http://127.0.0.1:${server.address().port}/api/v1`;
      const request = async (user, method, path = '', body, resource = 'bookings') => {
         const headers = { 'Content-Type': 'application/json' };
         if (user)
            headers.Authorization = `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET_KEY)}`;
         const response = await fetch(`${base}/${resource}${path}`, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
         });
         return {
            status: response.status,
            body: response.status === 204 ? null : await response.json(),
         };
      };
      await t.test('only review authors can update/delete through either route', async () => {
         const tour = await makeTour('Review ownership regression tour');
         const created = await request(
            guest,
            'POST',
            '',
            {
               tour: tour.id,
               review: 'Original review',
               rating: 5,
            },
            'review',
         );
         assert.equal(created.status, 201);
         const id = created.body.data.id;
         const routes = ['review', `tour/${tour.id}/reviews`];
         for (const resource of routes) {
            assert.equal(
               (await request(null, 'PATCH', `/${id}`, { rating: 1 }, resource)).status,
               401,
            );
            assert.equal(
               (await request(null, 'DELETE', `/${id}`, undefined, resource)).status,
               401,
            );
            assert.equal(
               (await request(other, 'PATCH', `/${id}`, { rating: 1 }, resource)).status,
               404,
            );
            assert.equal(
               (await request(other, 'DELETE', `/${id}`, undefined, resource)).status,
               404,
            );
            for (const body of [
               { user: other.id },
               { tour: tour.id },
               { $set: { user: other.id } },
               { rating: 1, user: other.id },
            ]) {
               assert.equal((await request(guest, 'PATCH', `/${id}`, body, resource)).status, 400);
            }
            assert.equal(
               (await request(guest, 'PATCH', `/${id}`, { rating: 6 }, resource)).status,
               400,
            );
         }
         let stored = await Review.findById(id);
         assert.equal(stored.review, 'Original review');
         assert.equal(stored.rating, 5);
         assert.equal(stored.user.id, guest.id);
         assert.equal(String(stored.tour), tour.id);
         assert.equal((await Tour.findById(tour.id)).ratingsAverage, 5);
         for (const resource of routes) {
            const updated = await request(
               guest,
               'PATCH',
               `/${id}`,
               {
                  review: 'Updated by author',
                  rating: 3,
               },
               resource,
            );
            assert.equal(updated.status, 200);
            assert.equal(updated.body.data.tour.rating, 3);
            assert.equal((await Tour.findById(tour.id)).ratingsAverage, 3);
         }
         assert.equal((await request(guest, 'DELETE', `/${id}`, undefined, routes[1])).status, 204);
         assert.equal(await Review.findById(id), null);
         stored = await Tour.findById(tour.id);
         assert.equal(stored.ratingsQuantity, 0);
         assert.equal(stored.ratingsAverage, 0);
         const second = await Review.create({
            tour: tour.id,
            user: guest.id,
            review: 'Second',
            rating: 4,
         });
         assert.equal(
            (await request(guest, 'DELETE', `/${second.id}`, undefined, 'review')).status,
            204,
         );
         for (const method of ['PATCH', 'DELETE']) {
            assert.equal(
               (
                  await request(
                     guest,
                     method,
                     `/${id}`,
                     method === 'PATCH' ? { rating: 2 } : undefined,
                     'review',
                  )
               ).status,
               404,
            );
         }
      });
      const tour = await makeTour('Booking integration tour');
      let bookingId;
      await t.test(
         'customer cannot choose owner, price, payment state or creation time',
         async () => {
            for (const extra of [
               { user: other.id },
               { price: -1 },
               { paid: true },
               { createdAt: startDate },
            ]) {
               assert.equal(
                  (await request(guest, 'POST', '', { tour: tour.id, startDate, ...extra })).status,
                  400,
               );
            }
            assert.equal(await Booking.countDocuments(), 0);
         },
      );
      await t.test(
         'customer books one seat at the server discount and can read the booking',
         async () => {
            const created = await request(guest, 'POST', '', { tour: tour.id, startDate });
            assert.equal(created.status, 201);
            assert.equal(created.body.data.user, guest.id);
            assert.equal(created.body.data.price, 450);
            assert.equal(created.body.data.paid, false);
            assert.equal(created.body.data.startDate, startDate);
            bookingId = created.body.data._id;
            const detail = await request(guest, 'GET', `/${bookingId}`);
            assert.equal(detail.status, 200);
            assert.equal(detail.body.data.tour.name, 'Booking integration tour');
            assert.equal(detail.body.data.user.password, undefined);
         },
      );
      await t.test('staff can book for another active customer', async () => {
         const created = await request(admin, 'POST', '', {
            tour: tour.id,
            user: other.id,
            startDate,
         });
         assert.equal(created.status, 201);
         assert.equal(created.body.data.user, other.id);
      });
      await t.test('customer access stays scoped even with forged filters', async () => {
         const own = await request(guest, 'GET');
         assert.equal(own.status, 200);
         assert.equal(own.body.data.length, 1);
         assert.equal(own.body.data[0]._id, bookingId);
         const forged = await request(guest, 'GET', `?user=${other.id}`);
         assert.equal(forged.status, 200);
         assert.equal(forged.body.data.length, 0);
         assert.equal((await request(other, 'GET', `/${bookingId}`)).status, 404);
         assert.equal((await request(null, 'GET')).status, 401);
         assert.equal((await request(admin, 'GET')).body.data.length, 2);
         assert.equal((await request(guest, 'PATCH', `/${bookingId}`, { paid: true })).status, 403);
         assert.equal((await request(guest, 'DELETE', `/${bookingId}`)).status, 403);
      });
      await t.test('invalid input and absent or inactive customers create no booking', async () => {
         const absent = new mongoose.Types.ObjectId().toString();
         for (const [user, body, status] of [
            [guest, { tour: 'bad-id', startDate }, 400],
            [guest, { tour: absent, startDate }, 404],
            [guest, { tour: tour.id }, 400],
            [guest, { tour: tour.id, startDate: 'invalid' }, 400],
            [guest, { tour: tour.id, startDate: '2020-01-01' }, 400],
            [
               guest,
               { tour: tour.id, startDate: new Date(Date.parse(nextDate) + 1000).toISOString() },
               400,
            ],
            [admin, { tour: tour.id, user: 'bad-id', startDate }, 400],
            [admin, { tour: tour.id, user: absent, startDate }, 404],
         ])
            assert.equal(
               (await request(user, 'POST', '', body)).status,
               status,
               JSON.stringify(body),
            );
         await User.updateOne({ _id: other._id }, { active: false });
         assert.equal(
            (await request(admin, 'POST', '', { tour: tour.id, user: other.id, startDate })).status,
            404,
         );
         await User.updateOne({ _id: other._id }, { active: true });
         assert.equal(await Booking.countDocuments(), 2);
      });
      await t.test('two concurrent requests cannot both reserve the last seat', async () => {
         const single = await makeTour('Last seat integration tour', 1);
         const results = await Promise.all(
            [guest, other].map((user) => request(user, 'POST', '', { tour: single.id, startDate })),
         );
         assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
         assert.equal(await Booking.countDocuments({ tour: single._id, startDate }), 1);
         assert.equal(
            (await request(guest, 'POST', '', { tour: single.id, startDate: nextDate })).status,
            201,
         );
      });
      await t.test('staff can only update a boolean payment confirmation', async () => {
         for (const body of [
            { price: 1 },
            { user: other.id },
            { tour: tour.id },
            { startDate: nextDate },
            { paid: 'true' },
            {},
         ]) {
            assert.equal((await request(admin, 'PATCH', `/${bookingId}`, body)).status, 400);
         }
         const paid = await request(leadGuide, 'PATCH', `/${bookingId}`, { paid: true });
         assert.equal(paid.status, 200);
         assert.equal(paid.body.data.booking.paid, true);
         assert.equal((await Booking.findById(bookingId)).paid, true);
      });
      await t.test('deleting a booking releases its seat', async () => {
         const single = await makeTour('Released seat integration tour', 1);
         const created = await request(guest, 'POST', '', { tour: single.id, startDate });
         assert.equal(created.status, 201);
         assert.equal((await request(admin, 'DELETE', `/${created.body.data._id}`)).status, 204);
         assert.equal(
            (await request(other, 'POST', '', { tour: single.id, startDate })).status,
            201,
         );
      });
      await t.test('legacy bookings without a departure date block new reservations', async () => {
         const legacy = await makeTour('Legacy booking integration tour', 1);
         await Booking.collection.insertOne({
            tour: legacy._id,
            user: guest._id,
            price: 497,
            paid: true,
         });
         assert.equal(
            (await request(other, 'POST', '', { tour: legacy.id, startDate })).status,
            409,
         );
         assert.equal(await Booking.countDocuments({ tour: legacy._id }), 1);
      });
      await t.test('invalid pagination and absent IDs return client errors', async () => {
         for (const query of ['?page=0', '?page=1.5', '?limit=-1', '?limit=101']) {
            assert.equal((await request(guest, 'GET', query)).status, 400);
         }
         const absent = new mongoose.Types.ObjectId().toString();
         assert.equal((await request(guest, 'GET', `/${absent}`)).status, 404);
         assert.equal((await request(admin, 'PATCH', `/${absent}`, { paid: true })).status, 404);
         assert.equal((await request(admin, 'DELETE', `/${absent}`)).status, 404);
      });
      await t.test(
         'failed insertion rolls back the tour version and preserves the seat',
         async (t) => {
            const rollback = await makeTour('Rollback booking integration tour', 1);
            const insert = t.mock.method(Booking.collection, 'insertOne', async () => {
               throw new Error('Simulated insertion failure');
            });
            try {
               assert.equal(
                  (await request(guest, 'POST', '', { tour: rollback.id, startDate })).status,
                  500,
               );
            } finally {
               insert.mock.restore();
            }
            assert.equal(await Booking.countDocuments({ tour: rollback._id }), 0);
            assert.equal((await Tour.collection.findOne({ _id: rollback._id })).__v, 0);
            assert.equal(
               (await request(other, 'POST', '', { tour: rollback.id, startDate })).status,
               201,
            );
         },
      );
      await t.test('tour without a discount uses its regular price', async () => {
         const regular = await makeTour('Regular price integration tour', 15, {
            priceDiscount: null,
         });
         const created = await request(guest, 'POST', '', { tour: regular.id, startDate });
         assert.equal(created.status, 201);
         assert.equal(created.body.data.price, 497);
      });
      await t.test('bookings remain readable after the tour is removed', async () => {
         const removed = await makeTour('Removed tour integration test');
         const created = await request(guest, 'POST', '', { tour: removed.id, startDate });
         assert.equal(created.status, 201);
         await Tour.deleteOne({ _id: removed._id });
         const detail = await request(guest, 'GET', `/${created.body.data._id}`);
         assert.equal(detail.status, 200);
         assert.equal(detail.body.data.tour, null);
      });
   },
);
