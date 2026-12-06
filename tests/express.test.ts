import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Server } from 'node:http';
import express from 'express';
import Tour from '../src/model/Tour.model';
import UserController from '../src/controllers/User.controller';
import UserService from '../src/services/User/User.service';
import ErrorController from '../src/controllers/Error.controller';
import AuthService from '../src/services/Auth/Auth.service';
import TourService from '../src/services/Tour/Tour.service';
import BookingService from '../src/services/Booking/Booking.service';
import ReviewService from '../src/services/Review/Review.service';
import type { IUser } from '../src/constans/User';
import type { IBooking } from '../src/constans/Booking';
import AppError from '../src/utils/appError';
import swaggerDocument from '../src/docs/swagger';
import logger from '../src/logger/winston';

const userController = new UserController(new UserService());
const errorController = new ErrorController(logger);

vi.mock('../src/configs/database.config', () => ({
   default: { connect: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../src/logger/winston', () => ({
   default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

let server: Server | undefined;
let base: string;
const find = vi
   .spyOn(Tour.collection, 'find')
   .mockImplementation(
      () => ({ toArray: async () => [] }) as unknown as ReturnType<typeof Tour.collection.find>,
   );

beforeAll(async () => {
   vi.stubEnv('NODE_ENV', 'production');
   vi.stubEnv('VERCEL', undefined);
   const { default: app } = await import('../src/index');
   server = await new Promise<Server>((resolve, reject) => {
      const listening = app.listen(0, '127.0.0.1', (error?: Error) =>
         error ? reject(error) : resolve(listening),
      );
   });
   const address = server.address();
   if (!address || typeof address === 'string') throw new Error('Missing test server address');
   base = `http://127.0.0.1:${address.port}`;
});

beforeEach(() => vi.clearAllMocks());

test('direct hosting does not trust forged proxy headers', async () => {
   const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
   const { default: app } = await import('../src/index');
   expect(app.get('trust proxy')).toBe(false);
   const remaining: number[] = [];
   for (const ip of ['203.0.113.101', '203.0.113.102']) {
      const response = await fetch(`${base}/api/v1/not-found`, {
         headers: { 'X-Forwarded-For': ip, Forwarded: `for=${ip}` },
      });
      await response.arrayBuffer();
      remaining.push(Number(response.headers.get('ratelimit')?.match(/remaining=(\d+)/)?.[1]));
   }
   expect(remaining[1]).toBe(remaining[0] - 1);
   errors.mockRestore();
});

afterAll(async () => {
   if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
         server!.close((error) => (error ? reject(error) : resolve()));
      });
   }
   vi.restoreAllMocks();
   vi.unstubAllEnvs();
});

test.each(['/', '/api/v1/not-found'])('unknown route %s returns JSON 404', async (path) => {
   const response = await fetch(`${base}${path}`);
   expect(response.status).toBe(404);
   expect(await response.json()).toMatchObject({ status: 'Fail' });
});

test('Swagger UI, its assets and the OpenAPI JSON are accessible without authentication', async () => {
   const html = await fetch(`${base}/api-docs/`);
   expect(html.status).toBe(200);
   expect(await html.text()).toContain('swagger-ui-init.js');
   expect(html.headers.get('content-security-policy')).toContain("script-src 'self'");
   expect(html.headers.get('content-security-policy')).not.toContain('upgrade-insecure-requests');
   for (const asset of ['swagger-ui.css', 'swagger-ui-bundle.js', 'swagger-ui-init.js']) {
      const response = await fetch(`${base}/api-docs/${asset}`);
      expect(response.status, asset).toBe(200);
      expect(response.headers.get('content-type'), asset).toMatch(/css|javascript/);
      if (asset === 'swagger-ui-init.js') expect(await response.text()).toContain('Natours API');
      else await response.arrayBuffer();
   }
   const json = await fetch(`${base}/api-docs.json`);
   expect(json.status).toBe(200);
   expect(await json.json()).toEqual(swaggerDocument);
   const api = await fetch(`${base}/api/v1/tour`);
   expect(api.headers.get('content-security-policy')).toContain('upgrade-insecure-requests');
   await api.arrayBuffer();
});

test('nested filters still work and MongoDB operators from query strings are removed', async () => {
   const response = await fetch(
      `${base}/api/v1/tour?price[gte]=100&price[$gt]=999&$where=unsafe&page=2&limit=3`,
   );
   expect(response.status).toBe(200);
   expect(await response.json()).toMatchObject({ total: 0, data: [] });
   const [filter, options] = find.mock.calls.at(-1)!;
   expect(filter).toEqual({ price: { $gte: 100 }, secretTour: { $ne: true } });
   expect(options).toMatchObject({ skip: 3, limit: 3 });
});

test('top tours overrides query options while keeping user filters', async () => {
   const response = await fetch(`${base}/api/v1/tour/top-5-cheap?limit=1&price[gte]=100`);
   expect(response.status).toBe(200);
   await response.json();
   const [filter, options] = find.mock.calls.at(-1)!;
   expect(filter).toMatchObject({ price: { $gte: 100 } });
   expect(options).toMatchObject({
      limit: 5,
      sort: { ratingsAverage: -1, price: 1 },
      projection: { name: 1, price: 1, ratingsAverage: 1, summary: 1, difficulty: 1 },
   });
});

test('login without a body keeps returning a client error', async () => {
   const response = await fetch(`${base}/api/v1/log-in`, { method: 'POST' });
   expect(response.status).toBe(400);
});

test.each([
   ['GET', '/user', 'admin', 'guest', 200],
   ['GET', '/tour/monthly-plan/2026', 'guide', 'guest', 200],
   ['PATCH', '/bookings/booking-id', 'admin', 'guest', 200],
   ['POST', '/review', 'guest', 'admin', 201],
] as const)(
   'class route %s %s keeps authentication and role checks before controller dispatch',
   async (method, path, allowed, denied, status) => {
      const authorize = vi
         .spyOn(AuthService.prototype, 'authorize')
         .mockImplementation(async (role) => {
            if (!role) throw new AppError('You are not logged in!', 401);
            return { id: 'user-id', role } as IUser;
         });
      const users = vi.spyOn(UserService.prototype, 'getAllUsers').mockResolvedValue([]);
      const monthly = vi.spyOn(TourService.prototype, 'getMonthlyPlan').mockResolvedValue([]);
      const update = vi
         .spyOn(BookingService.prototype, 'updateOne')
         .mockResolvedValue({ paid: true } as IBooking);
      const review = vi
         .spyOn(ReviewService.prototype, 'createOne')
         .mockResolvedValue({ rating: 5 } as Awaited<ReturnType<ReviewService['createOne']>>);
      const services = [users, monthly, update, review];
      const request = (role?: string) =>
         fetch(`${base}/api/v1${path}`, {
            method,
            headers: {
               'Content-Type': 'application/json',
               ...(role ? { Authorization: `Bearer ${role}` } : {}),
            },
            ...(method === 'GET' ? {} : { body: JSON.stringify({ paid: true, rating: 5 }) }),
         });
      try {
         expect((await request()).status).toBe(401);
         expect((await request(denied)).status).toBe(403);
         for (const service of services) expect(service).not.toHaveBeenCalled();
         const response = await request(allowed);
         expect(response.status).toBe(status);
         await response.arrayBuffer();
         if (path === '/user') expect(users).toHaveBeenCalledOnce();
         else if (path.startsWith('/tour')) expect(monthly).toHaveBeenCalledWith('2026');
         else if (path.startsWith('/bookings')) {
            expect(update).toHaveBeenCalledWith('booking-id', { paid: true, rating: 5 });
         } else {
            expect(review).toHaveBeenCalledWith({
               paid: true,
               rating: 5,
               user: 'user-id',
               tour: undefined,
            });
         }
      } finally {
         authorize.mockRestore();
         for (const service of services) service.mockRestore();
      }
   },
);

test('shared review router keeps nested tour parameters isolated between requests', async () => {
   const authorize = vi
      .spyOn(AuthService.prototype, 'authorize')
      .mockResolvedValue({ id: 'user-id', role: 'guest' } as IUser);
   const reviews = vi.spyOn(ReviewService.prototype, 'getReviews').mockResolvedValue([]);
   try {
      const headers = { Authorization: 'Bearer fixture' };
      const nested = await fetch(`${base}/api/v1/tour/tour-id/reviews`, { headers });
      expect(nested.status).toBe(200);
      await nested.arrayBuffer();
      expect(reviews).toHaveBeenLastCalledWith({}, 'tour-id');
      const direct = await fetch(`${base}/api/v1/review`, { headers });
      expect(direct.status).toBe(200);
      await direct.arrayBuffer();
      expect(reviews).toHaveBeenLastCalledWith({}, undefined);
   } finally {
      authorize.mockRestore();
      reviews.mockRestore();
   }
});

test('current-user route resolves me before the generic user ID route', async () => {
   const authorize = vi
      .spyOn(AuthService.prototype, 'authorize')
      .mockResolvedValue({ id: 'user-id', role: 'guest' } as IUser);
   const users = vi
      .spyOn(UserService.prototype, 'getOne')
      .mockResolvedValue({ id: 'user-id', name: 'Test user' } as IUser);
   try {
      const response = await fetch(`${base}/api/v1/user/me`, {
         headers: { Authorization: 'Bearer fixture' },
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ data: { id: 'user-id' } });
      expect(users).toHaveBeenCalledWith('user-id');
   } finally {
      authorize.mockRestore();
      users.mockRestore();
   }
});

test('production logs original database errors once without exposing diagnostics to clients', async () => {
   const error = new Error('Database unavailable');
   error.stack = 'Error: Database unavailable\n    at databaseDriver (database.ts:12:3)';
   const read = vi.spyOn(Tour.collection, 'findOne').mockRejectedValueOnce(error);
   try {
      const response = await fetch(`${base}/api/v1/tour/507f1f77bcf86cd799439011`);
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ status: 'Error', message: 'Something went wrong!' });
      expect(logger.error).toHaveBeenCalledOnce();
      const log = vi.mocked(logger.error).mock.calls[0][0];
      expect(log).toContain('Database unavailable');
      expect(log).toContain('databaseDriver');
      expect(log).toContain('500');
   } finally {
      read.mockRestore();
   }
});

test('production logs database errors before converting them to operational errors', async () => {
   const response = await fetch(`${base}/api/v1/tour/invalid-id`);
   expect(response.status).toBe(400);
   expect(await response.json()).toMatchObject({
      status: 'Fail',
      message: 'Invalid _id: invalid-id.',
   });
   expect(logger.error).toHaveBeenCalledOnce();
   expect(vi.mocked(logger.error).mock.calls[0][0]).toContain('CastError');
   expect(vi.mocked(logger.error).mock.calls[0][0]).toContain('400');
});

test('production logs controller errors once', async () => {
   const response = await fetch(`${base}/api/v1/log-in`, { method: 'POST' });
   expect(response.status).toBe(400);
   expect(logger.error).toHaveBeenCalledOnce();
   expect(vi.mocked(logger.error).mock.calls[0][0]).toContain('POST');
});

test('production logs the original cause of wrapped authorization errors once', async () => {
   const response = await fetch(`${base}/api/v1/bookings`, {
      headers: { Authorization: 'Bearer invalid-token' },
   });
   expect(response.status).toBe(401);
   expect(JSON.stringify(await response.json())).not.toContain('JsonWebTokenError');
   expect(logger.error).toHaveBeenCalledOnce();
   expect(vi.mocked(logger.error).mock.calls[0][0]).toContain('JsonWebTokenError');
});

test('production JSON error logs exclude raw bodies and passwords', async () => {
   const response = await fetch(`${base}/api/v1/sign-up`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"password":"never-log-this-password",}',
   });
   expect(response.status).toBeGreaterThanOrEqual(400);
   await response.arrayBuffer();
   expect(logger.error).toHaveBeenCalledOnce();
   const logs = vi.mocked(logger.error).mock.calls.flat().join('\n');
   expect(logs).toMatch(/invalid json/i);
   expect(logs).not.toContain('never-log-this-password');
});

test.each(['development', 'production'])(
   'malformed JSON on reset-password does not log the URL token in %s',
   async (environment) => {
      vi.stubEnv('NODE_ENV', environment);
      try {
         const response = await fetch(`${base}/api/v1/reset-password/private-reset-token`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: '{"password":"never-log-this-password",}',
         });
         expect(response.status).toBeGreaterThanOrEqual(400);
         await response.arrayBuffer();
         expect(logger.error).toHaveBeenCalledOnce();
         const logs = vi.mocked(logger.error).mock.calls.flat().join('\n');
         expect(logs).toContain('PATCH /api/v1/reset-password/:token');
         expect(logs).not.toContain('private-reset-token');
         expect(logs).not.toContain('never-log-this-password');
      } finally {
         vi.stubEnv('NODE_ENV', 'production');
      }
   },
);

test('development JSON errors are readable and omit the raw request body', async () => {
   vi.stubEnv('NODE_ENV', 'development');
   try {
      const response = await fetch(`${base}/api/v1/sign-up`, {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: '{"name":"Test user","password":"do-not-log-this-password",}',
      });
      expect(response.status).toBe(400);
      const error = await response.json();
      expect(error).toMatchObject({
         status: 'Fail',
         statusCode: 400,
         error: { name: 'SyntaxError', type: 'entity.parse.failed' },
      });
      expect(error.message).toMatch(/invalid json/i);
      expect(error.stack).toBeInstanceOf(Array);
      expect(error.stack.length).toBeGreaterThan(0);
      expect(JSON.stringify(error)).not.toContain('do-not-log-this-password');
      const logs = vi.mocked(logger.error).mock.calls.flat().join('\n');
      expect(logs).toContain('POST /api/v1/sign-up');
      expect(logs).toContain('400');
      expect(logs).not.toContain('do-not-log-this-password');
   } finally {
      vi.stubEnv('NODE_ENV', 'production');
   }
});

test.each([
   ['image/png', 200],
   ['text/plain', 400],
])('photo uploads with type %s return %i', async (type, status) => {
   const app = express();
   app.post('/photo', userController.uploadUserPhoto, (req, res) => {
      res.json({ content: req.file?.buffer.toString(), type: req.file?.mimetype });
   });
   app.use(errorController.handle);
   const uploadServer = await new Promise<Server>((resolve, reject) => {
      const listening = app.listen(0, '127.0.0.1', (error?: Error) =>
         error ? reject(error) : resolve(listening),
      );
   });
   try {
      const address = uploadServer.address();
      if (!address || typeof address === 'string') throw new Error('Missing upload address');
      const body = new FormData();
      body.append('photo', new Blob(['photo'], { type }), 'photo.png');
      const response = await fetch(`http://127.0.0.1:${address.port}/photo`, {
         method: 'POST',
         body,
      });
      expect(response.status).toBe(status);
      if (status === 200) {
         expect(await response.json()).toEqual({ content: 'photo', type });
      }
   } finally {
      await new Promise<void>((resolve, reject) => {
         uploadServer.close((error) => (error ? reject(error) : resolve()));
      });
   }
});
