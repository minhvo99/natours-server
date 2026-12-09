import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Server } from 'node:http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import Blog from '../src/model/Blog.model';
import User from '../src/model/User.model';

vi.hoisted(() => {
   process.env.JWT_SECRET_KEY = 'blog-test-secret';
});
vi.mock('../src/configs/database.config', () => ({
   default: { connect: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../src/logger/winston', () => ({
   default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

const publishedId = new mongoose.Types.ObjectId();
const draftId = new mongoose.Types.ObjectId();
const staffId = new mongoose.Types.ObjectId();
const guestId = new mongoose.Types.ObjectId();
const posts = () => [
   {
      _id: publishedId,
      title: 'Published post',
      slug: 'published-post',
      content: 'Live content',
      author: staffId,
      status: 'published',
      __v: 0,
   },
   {
      _id: draftId,
      title: 'Draft post',
      slug: 'draft-post',
      content: 'Hidden content',
      author: staffId,
      status: 'draft',
      __v: 0,
   },
];
let stored: Record<string, any>[];
let server: Server;
let base: string;
const token = (id: mongoose.Types.ObjectId) => jwt.sign({ id: id.toString() }, 'blog-test-secret');
const request = (method: string, path = '', body?: object, user?: mongoose.Types.ObjectId) =>
   fetch(`${base}/api/v1/blog${path}`, {
      method,
      headers: {
         'Content-Type': 'application/json',
         ...(user ? { Authorization: `Bearer ${token(user)}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
   });

const matches = (doc: Record<string, any>, filter: Record<string, any>) =>
   Object.entries(filter).every(([key, value]) => {
      if (value === undefined) return true;
      // Operator objects ({$ne: ...}) are not evaluated; ObjectIds compare by value.
      if (typeof value === 'object' && (value as any)?._bsontype !== 'ObjectId') return true;
      return String(doc[key]) === String(value);
   });
vi.spyOn(Blog.collection, 'find').mockImplementation(
   (filter: any) => ({ toArray: async () => stored.filter((doc) => matches(doc, filter)) }) as any,
);
vi.spyOn(Blog.collection, 'findOne').mockImplementation(
   async (filter: any) => stored.find((doc) => matches(doc, filter)) ?? null,
);
vi.spyOn(Blog.collection, 'insertOne').mockImplementation(async (doc: any) => {
   stored.push({ ...doc });
   return { acknowledged: true, insertedId: doc._id } as any;
});
vi.spyOn(Blog.collection, 'findOneAndUpdate').mockImplementation((async (
   filter: any,
   update: any,
) => {
   const doc = stored.find((candidate) => matches(candidate, filter));
   if (!doc) return null;
   Object.assign(doc, update.$set);
   return { ...doc };
}) as any);
vi.spyOn(Blog.collection, 'findOneAndDelete').mockImplementation((async (filter: any) => {
   const index = stored.findIndex((candidate) => matches(candidate, filter));
   if (index === -1) return null;
   return stored.splice(index, 1)[0];
}) as any);
vi.spyOn(User.collection, 'find').mockImplementation(
   () =>
      ({
         toArray: async () => [{ _id: staffId, name: 'Blog staff', photo: 'staff.jpg' }],
      }) as any,
);
vi.spyOn(User.collection, 'findOne').mockImplementation(async (filter: any) => ({
   _id: filter._id,
   name: 'Blog test user',
   email: 'blog@example.com',
   active: true,
   role: String(filter._id) === String(staffId) ? 'admin' : 'guest',
}));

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
   stored = posts();
   vi.clearAllMocks();
});
afterAll(async () => {
   if (server?.listening)
      await new Promise<void>((resolve, reject) =>
         server.close((error) => (error ? reject(error) : resolve())),
      );
   vi.restoreAllMocks();
   vi.unstubAllEnvs();
});

test('the public list returns only published posts with a populated author', async () => {
   const response = await request('GET');
   expect(response.status).toBe(200);
   const { total, data } = await response.json();
   expect(total).toBe(1);
   expect(data[0]).toMatchObject({ title: 'Published post', status: 'published' });
   expect(data[0].author).toMatchObject({ name: 'Blog staff' });
});
test.each(['?status=draft', '?status[ne]=published'])(
   'client status filters cannot leak drafts: %s',
   async (query) => {
      const response = await request('GET', query);
      expect(response.status).toBe(200);
      const { data } = await response.json();
      expect(data.map((post: any) => post.status)).toEqual(['published']);
   },
);
test('a published post is readable by slug without authentication', async () => {
   const response = await request('GET', '/published-post');
   expect(response.status).toBe(200);
   expect((await response.json()).data).toMatchObject({ title: 'Published post' });
});
test.each(['/draft-post', '/missing-post'])('%s is hidden behind 404', async (slug) => {
   expect((await request('GET', slug)).status).toBe(404);
});
test('the admin list requires staff and includes drafts', async () => {
   expect((await request('GET', '/admin')).status).toBe(401);
   expect((await request('GET', '/admin', undefined, guestId)).status).toBe(403);
   const response = await request('GET', '/admin', undefined, staffId);
   expect(response.status).toBe(200);
   const { total, data } = await response.json();
   expect(total).toBe(2);
   expect(data.map((post: any) => post.status).sort()).toEqual(['draft', 'published']);
});
test('writes require authentication and staff role', async () => {
   expect((await request('POST', '', { title: 'New', content: 'Body' })).status).toBe(401);
   expect((await request('POST', '', { title: 'New', content: 'Body' }, guestId)).status).toBe(403);
   expect((await request('PATCH', `/${publishedId}`, { title: 'New' }, guestId)).status).toBe(403);
   expect((await request('DELETE', `/${publishedId}`, undefined, guestId)).status).toBe(403);
   expect(stored).toHaveLength(2);
});
test('staff creation slugs the title, defaults to draft and ignores a forged author', async () => {
   const response = await request(
      'POST',
      '',
      { title: 'Alpine Secrets', content: 'Body', author: guestId.toString() },
      staffId,
   );
   expect(response.status).toBe(201);
   const created = stored.find((post) => post.title === 'Alpine Secrets');
   expect(created).toMatchObject({ slug: 'alpine-secrets', status: 'draft' });
   expect(String(created?.author)).toBe(staffId.toString());
});
test('staff can publish a draft and the post appears publicly', async () => {
   const response = await request('PATCH', `/${draftId}`, { status: 'published' }, staffId);
   expect(response.status).toBe(200);
   expect(stored.find((post) => String(post._id) === String(draftId))?.status).toBe('published');
   const list = await (await request('GET')).json();
   expect(list.total).toBe(2);
});
test('staff can delete a post and missing posts return 404', async () => {
   expect((await request('DELETE', `/${draftId}`, undefined, staffId)).status).toBe(204);
   expect(stored).toHaveLength(1);
   expect((await request('DELETE', `/${draftId}`, undefined, staffId)).status).toBe(404);
   expect((await request('PATCH', `/${draftId}`, { title: 'Gone' }, staffId)).status).toBe(404);
});
test.each([
   {},
   { title: 'No content' },
   { content: 'No title' },
   { title: 'T'.repeat(101), content: 'Body' },
   { title: 'Bad status', content: 'Body', status: 'archived' },
])('schema rejects invalid blog input %j', (changes) => {
   expect(new Blog({ author: staffId, ...changes }).validateSync()).toBeDefined();
});
