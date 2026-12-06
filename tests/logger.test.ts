import { afterEach, expect, test, vi } from 'vitest';
import fs from 'node:fs';
import winston from 'winston';

afterEach(() => {
   vi.restoreAllMocks();
   vi.unstubAllEnvs();
   vi.resetModules();
});

test('Vercel logger starts without writing to the application filesystem', async () => {
   vi.stubEnv('VERCEL', '1');
   const existsSync = fs.existsSync;
   vi.spyOn(fs, 'existsSync').mockImplementation((path) =>
      String(path).endsWith('/logs') ? false : existsSync(path),
   );
   vi.spyOn(fs, 'mkdirSync').mockImplementation(() => {
      throw new Error('EROFS: read-only application filesystem');
   });

   const { default: logger } = await import('../src/logger/winston');
   try {
      expect(logger.transports).toHaveLength(1);
      expect(logger.transports[0]).toBeInstanceOf(winston.transports.Console);
   } finally {
      logger.close();
   }
});

test('local logger retains console and file logging', async () => {
   vi.stubEnv('VERCEL', undefined);
   const { default: logger } = await import('../src/logger/winston');
   try {
      expect(logger.transports).toHaveLength(2);
      expect(logger.transports[0]).toBeInstanceOf(winston.transports.Console);
      expect(logger.transports[1]).toBeInstanceOf(winston.transports.File);
   } finally {
      logger.close();
   }
});
