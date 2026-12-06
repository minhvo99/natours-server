import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import type { Server } from 'node:http';

vi.mock('../src/configs/database.config', () => ({
   default: { connect: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../src/logger/winston', () => ({
   default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

let server: Server;
let base: string;
const errors = vi.spyOn(console, 'error').mockImplementation(() => {});

beforeAll(async () => {
   vi.stubEnv('NODE_ENV', 'production');
   vi.stubEnv('VERCEL', '1');
   const { default: app } = await import('../src/index');
   expect(app.get('trust proxy')).toBe(1);
   server = await new Promise<Server>((resolve) => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
   });
   const address = server.address();
   if (!address || typeof address === 'string') throw new Error('Missing server address');
   base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
   if (server?.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
   vi.unstubAllEnvs();
   vi.restoreAllMocks();
});

async function request(ip?: string, forwarded = 'for=192.0.2.10') {
   const response = await fetch(`${base}/api/v1/not-found`, {
      headers: { ...(ip ? { 'X-Forwarded-For': ip } : {}), Forwarded: forwarded },
   });
   await response.arrayBuffer();
   const match = response.headers.get('ratelimit')?.match(/remaining=(\d+)/);
   if (!match) throw new Error('Missing rate-limit remaining count');
   return { status: response.status, remaining: Number(match[1]) };
}

test('ignores Forwarded without proxy-validation errors, including socket-IP fallback', async () => {
   expect((await request()).status).toBe(404);
   expect(errors).not.toHaveBeenCalled();
});

test('keeps separate counters for distinct Vercel client IPs', async () => {
   expect((await request('203.0.113.1')).remaining).toBe(99);
   expect((await request('203.0.113.2')).remaining).toBe(99);
   expect((await request('203.0.113.1')).remaining).toBe(98);
   expect(errors).not.toHaveBeenCalled();
});

test('changing Forwarded or prepending IPs cannot bypass the 100-request limit', async () => {
   for (let i = 0; i < 100; i++) {
      const result = await request(`198.51.100.${i}, 203.0.113.55`, `for=192.0.2.${i}`);
      expect(result).toEqual({ status: 404, remaining: 99 - i });
   }
   expect(await request('198.51.100.250, 203.0.113.55', 'for=192.0.2.250')).toEqual({
      status: 429,
      remaining: 0,
   });
   expect((await request('203.0.113.56')).remaining).toBe(99);
});

test('preserves the default IPv6 subnet limit', async () => {
   expect((await request('2001:db8:abcd:1200::1')).remaining).toBe(99);
   expect((await request('2001:db8:abcd:12ff::2')).remaining).toBe(98);
   expect((await request('2001:db8:abcd:1300::1')).remaining).toBe(99);
});
