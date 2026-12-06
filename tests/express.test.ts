import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Server } from 'node:http';
import express from 'express';
import Tour from '../src/model/Tour.model';
import { uploadUserPhoto } from '../src/controllers/User.controller';
import { errorHandler } from '../src/controllers/Error.controller';
import swaggerDocument from '../src/docs/swagger';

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
   ['image/png', 200],
   ['text/plain', 400],
])('photo uploads with type %s return %i', async (type, status) => {
   const app = express();
   app.post('/photo', uploadUserPhoto, (req, res) => {
      res.json({ content: req.file?.buffer.toString(), type: req.file?.mimetype });
   });
   app.use(errorHandler);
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
