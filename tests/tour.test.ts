import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Server } from 'node:http';
import { readdir, unlink } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';
import Tour from '../src/model/Tour.model';
import User from '../src/model/User.model';
import Review from '../src/model/Review.model';

vi.hoisted(() => {
   process.env.JWT_SECRET_KEY = 'tour-test-secret';
});
vi.mock('../src/configs/database.config', () => ({
   default: { connect: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../src/logger/winston', () => ({
   default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

const tourId = new mongoose.Types.ObjectId();
const staffId = new mongoose.Types.ObjectId();
const guestId = new mongoose.Types.ObjectId();
const leadGuideId = new mongoose.Types.ObjectId();
const input = () => ({
   name: 'Tour regression test',
   duration: 7,
   maxGroupSize: 15,
   difficulty: 'easy',
   price: 497,
   priceDiscount: 450,
   summary: 'Test tour',
   description: 'Test description',
   imageCover: 'banner-01.jpg',
   images: ['banner-02.jpg'],
   guides: [],
});
let stored: Record<string, any> | null;
let server: Server;
let base: string;
const uploaded: string[] = [];
const token = (id: mongoose.Types.ObjectId) => jwt.sign({ id: id.toString() }, 'tour-test-secret');
const request = (method: string, path = `/${tourId}`, body?: object | FormData, user = staffId) =>
   fetch(`${base}/api/v1/tour${path}`, {
      method,
      headers: {
         Authorization: `Bearer ${token(user)}`,
         ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
   });
vi.spyOn(Tour.collection, 'findOne').mockImplementation(async (filter: any) => {
   if (!stored || String(filter._id) !== String(stored._id)) return null;
   if (filter.secretTour && stored.secretTour === true) return null;
   return { ...stored };
});
vi.spyOn(Tour.collection, 'find').mockImplementation(
   (filter: any) =>
      ({
         toArray: async () =>
            stored && !(filter.secretTour && stored.secretTour) ? [{ ...stored }] : [],
      }) as any,
);
const updateOne = vi
   .spyOn(Tour.collection, 'updateOne')
   .mockImplementation(async (_filter: any, update: any) => {
      if (stored) Object.assign(stored, update.$set);
      return { acknowledged: true, matchedCount: 1, modifiedCount: 1 } as any;
   });
vi.spyOn(Tour.collection, 'findOneAndUpdate').mockImplementation(
   async (_filter: any, update: any) => {
      if (!stored) return null;
      Object.assign(stored, update.$set);
      return { ...stored };
   },
);
vi.spyOn(Tour.collection, 'findOneAndDelete').mockImplementation(async (filter: any) => {
   if (!stored || (filter.secretTour && stored.secretTour)) return null;
   const old = stored;
   stored = null;
   return old;
});
vi.spyOn(Tour.collection, 'insertOne').mockImplementation(async (doc: any) => {
   stored = { ...doc };
   return { acknowledged: true, insertedId: doc._id };
});
vi.spyOn(User.collection, 'findOne').mockImplementation(async (filter: any) => ({
   _id: filter._id,
   name: 'Tour test user',
   email: 'tour@example.com',
   active: true,
   role:
      String(filter._id) === String(staffId)
         ? 'admin'
         : String(filter._id) === String(leadGuideId)
           ? 'lead-guide'
           : 'guest',
}));

vi.spyOn(Review.collection, 'find').mockImplementation(() => ({ toArray: async () => [] }) as any);

beforeAll(async () => {
   vi.stubEnv('NODE_ENV', 'production');
   const { default: app } = await import('../src/index');
   server = await new Promise<Server>((resolve, reject) => {
      const listening = app.listen(0, '127.0.0.1', (error?: Error) =>
         error ? reject(error) : resolve(listening),
      );
   });
   const address = server.address();
   if (!address || typeof address === 'string') throw new Error('Missing test address');
   base = `http://127.0.0.1:${address.port}`;
});
beforeEach(() => {
   stored = { ...input(), _id: tourId, __v: 0, slug: 'tour-regression-test', secretTour: false };
   vi.clearAllMocks();
});
afterAll(async () => {
   await Promise.all(uploaded.map((file) => unlink(`publict/tours/${file}`)));
   if (server?.listening)
      await new Promise<void>((resolve, reject) =>
         server.close((error) => (error ? reject(error) : resolve())),
      );
   vi.restoreAllMocks();
   vi.unstubAllEnvs();
});

test('staff PATCH JSON updates the stored tour without replacing image filenames', async () => {
   const response = await request('PATCH', undefined, { name: 'Renamed regression tour' });
   expect(response.status).toBe(200);
   expect(stored?.name).toBe('Renamed regression tour');
   expect(stored?.imageCover).toBe('banner-01.jpg');
});
test('staff can update a discount alone and cannot lower price below the stored discount', async () => {
   expect((await request('PATCH', undefined, { priceDiscount: 400 })).status).toBe(200);
   expect(stored?.priceDiscount).toBe(400);
   expect((await request('PATCH', undefined, { price: 100 })).status).toBe(400);
   expect(stored?.price).toBe(497);
});
test('missing tours return 404 for read, update and delete', async () => {
   stored = null;
   for (const method of ['GET', 'PATCH', 'DELETE']) {
      const response = await request(
         method,
         undefined,
         method === 'PATCH' ? { price: 599 } : undefined,
      );
      expect(response.status, method).toBe(404);
   }
});
test('staff can unhide and delete secret tours while public reads hide them', async () => {
   stored!.secretTour = true;
   expect((await request('GET')).status).toBe(404);
   expect((await request('PATCH', undefined, { secretTour: false })).status).toBe(200);
   expect(stored?.secretTour).toBe(false);
   stored!.secretTour = true;
   expect((await request('DELETE')).status).toBe(204);
   expect(stored).toBeNull();
});
test.each([
   { price: -1 },
   { duration: 0 },
   { duration: -1 },
   { maxGroupSize: 0 },
   { maxGroupSize: 1.5 },
   { price: Infinity },
   { priceDiscount: -1 },
])('schema rejects invalid tour numbers %j', (changes) => {
   expect(new Tour({ ...input(), ...changes }).validateSync()).toBeDefined();
});
test('tour creation time is evaluated for each document', async () => {
   const first = new Tour(input());
   await setTimeout(10);
   const second = new Tour(input());
   expect(second.createdAt!.getTime()).toBeGreaterThan(first.createdAt!.getTime());
});
test('reads return static image URLs and serve the actual image', async () => {
   // Avoid review population: this assertion covers the public list serializer.
   const response = await request('GET', '');
   expect(response.status).toBe(200);
   const { data } = await response.json();
   expect(data[0].imageCover).toBe('/img/tours/banner-01.jpg');
   expect(data[0].images).toEqual(['/img/tours/banner-02.jpg']);
   const image = await fetch(`${base}${data[0].imageCover}`);
   expect(image.status).toBe(200);
   expect(image.headers.get('content-type')).toContain('image/jpeg');
});
test.each(['?limit=101', '?limit=-1', '?limit=1.5', '?page=0', '?page=bad'])(
   'public list rejects invalid pagination %s',
   async (query) => {
      expect((await request('GET', query)).status).toBe(400);
   },
);
test.each(['POST', 'PATCH', 'DELETE'])('guest cannot %s tours', async (method) => {
   const response = await request(
      method,
      method === 'POST' ? '' : undefined,
      method === 'DELETE' ? undefined : input(),
      guestId,
   );
   expect(response.status).toBe(403);
   expect(stored?.name).toBe('Tour regression test');
});
test('staff can create a tour', async () => {
   const response = await request('POST', '', input());
   expect(response.status).toBe(201);
   expect(stored?.name).toBe(input().name);
});
test.each(['imageCover', 'images'])(
   'staff can upload %s alone and read back its file',
   async (field) => {
      const buffer = await sharp({
         create: { width: 2, height: 2, channels: 3, background: 'red' },
      })
         .png()
         .toBuffer();
      const body = new FormData();
      body.append(field, new Blob([buffer], { type: 'image/png' }), 'test.png');
      const response = await request('PATCH', undefined, body);
      const filename = field === 'imageCover' ? stored?.imageCover : stored?.images?.[0];
      if (filename?.startsWith('tour-')) uploaded.push(filename);
      expect(response.status).toBe(200);
      expect(filename).toMatch(/^tour-.*\.jpeg$/);
      const image = await fetch(`${base}/img/tours/${filename}`);
      expect(image.status).toBe(200);
      expect((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).width).toBe(2000);
   },
);
test('oversized multipart images return 413 without updating the tour', async () => {
   const body = new FormData();
   body.append(
      'imageCover',
      new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' }),
      'big.png',
   );
   expect((await request('PATCH', undefined, body)).status).toBe(413);
   expect(stored?.imageCover).toBe('banner-01.jpg');
});

test('a concurrent change returns 409 instead of overwriting the stored tour', async () => {
   updateOne.mockResolvedValueOnce({
      acknowledged: true,
      matchedCount: 0,
      modifiedCount: 0,
   } as any);
   const response = await request('PATCH', undefined, { price: 599 });
   expect(response.status).toBe(409);
   expect(stored?.price).toBe(497);
   const [filter, update] = updateOne.mock.calls.at(-1)!;
   expect(filter).toMatchObject({ __v: 0 });
   expect(update).toMatchObject({ $inc: { __v: 1 } });
});
test('corrupt images return a client error without changing the stored filename', async () => {
   const body = new FormData();
   body.append('imageCover', new Blob(['not an image'], { type: 'image/png' }), 'bad.png');
   expect((await request('PATCH', undefined, body)).status).toBe(400);
   expect(stored?.imageCover).toBe('banner-01.jpg');
});
test('a tour detail includes reviews and image URLs', async () => {
   const response = await request('GET');
   expect(response.status).toBe(200);
   expect((await response.json()).data).toMatchObject({
      name: 'Tour regression test',
      reviews: [],
      imageCover: '/img/tours/banner-01.jpg',
   });
});
test('lead-guide can update tours', async () => {
   expect((await request('PATCH', undefined, { price: 599 }, leadGuideId)).status).toBe(200);
   expect(stored?.price).toBe(599);
});

test('oversized uploads also return 413 in development', async () => {
   vi.stubEnv('NODE_ENV', 'development');
   try {
      const body = new FormData();
      body.append(
         'imageCover',
         new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' }),
         'big.png',
      );
      expect((await request('PATCH', undefined, body)).status).toBe(413);
   } finally {
      vi.stubEnv('NODE_ENV', 'production');
   }
});

test('public tour images allow cross-origin embedding', async () => {
   const response = await fetch(`${base}/img/tours/banner-01.jpg`, {
      headers: { Origin: 'http://localhost:4200' },
   });
   expect(response.status).toBe(200);
   expect(response.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
   const api = await request('GET', '');
   expect(api.headers.get('cross-origin-resource-policy')).toBe('same-origin');
});
test('a tour without reviews remains editable when its stored average is zero', async () => {
   stored!.ratingsAverage = 0;
   stored!.ratingsQuantity = 0;
   expect((await request('PATCH', undefined, { name: 'Renamed unrated tour' })).status).toBe(200);
   expect(stored?.name).toBe('Renamed unrated tour');
   expect(stored?.ratingsAverage).toBe(0);
});
test('a zero average is rejected when a tour has reviews', () => {
   const tour = new Tour({ ...input(), ratingsAverage: 0, ratingsQuantity: 1 });
   expect(tour.validateSync()?.errors.ratingsAverage).toBeDefined();
});
test.each([
   ['missing', 404],
   ['validation', 400],
   ['fields', 400],
   ['conflict', 409],
   ['database', 500],
   ['partial', 400],
] as const)('failed %s upload leaves no new file on disk', async (failure, status) => {
   if (failure === 'missing') stored = null;
   if (failure === 'conflict')
      updateOne.mockResolvedValueOnce({
         acknowledged: true,
         matchedCount: 0,
         modifiedCount: 0,
      } as any);
   if (failure === 'database')
      updateOne.mockRejectedValueOnce(new Error('Simulated database failure'));
   const before = await readdir('publict/tours');
   const buffer = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'blue' } })
      .png()
      .toBuffer();
   const body = new FormData();
   body.append('imageCover', new Blob([buffer], { type: 'image/png' }), 'cover.png');
   if (failure === 'validation') body.append('price', '-1');
   if (failure === 'fields') body.append('unknown', 'bad');
   if (failure === 'partial')
      body.append('images', new Blob(['broken'], { type: 'image/png' }), 'broken.png');
   const response = await request('PATCH', undefined, body);
   const after = await readdir('publict/tours');
   const added = after.filter((name) => !before.includes(name));
   uploaded.push(...added.filter((name) => name.startsWith(`tour-${tourId}-`)));
   expect(response.status).toBe(status);
   expect(added).toEqual([]);
});
