import { afterEach, expect, test, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import AppError from '../utils/appError';
import ErrorController from './Error.controller';

afterEach(() => vi.unstubAllEnvs());

test.each(['development', 'production'])(
   'redacts reset tokens when JSON parsing fails before routing in %s',
   (environment) => {
      vi.stubEnv('NODE_ENV', environment);
      const { controller, logger, response, next } = fixture();
      const request = {
         method: 'PATCH',
         path: '/api/v1/RESET-password/private-reset-token',
      } as Request;
      const error = Object.assign(new SyntaxError('Invalid JSON'), {
         statusCode: 400,
         type: 'entity.parse.failed',
      });
      controller.handle(error, request, response as unknown as Response, next);
      expect(logger.error).toHaveBeenCalledOnce();
      const log = logger.error.mock.calls[0][0];
      expect(log).toContain('PATCH /api/v1/RESET-password/:token');
      expect(log).not.toContain('private-reset-token');
      expect(log).toContain('Invalid JSON body');
   },
);

const fixture = () => {
   const logger = { error: vi.fn() };
   const controller = new ErrorController(logger);
   const request = {
      method: 'GET',
      path: '/api/v1/tour/private-id',
      route: { path: '/tour/:id' },
   } as Request;
   const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
   const next = vi.fn();
   return { controller, logger, request, response, next };
};

test('detached error middleware keeps its injected logger and Express four-argument signature', () => {
   vi.stubEnv('NODE_ENV', 'production');
   const { controller, logger, request, response, next } = fixture();
   const { handle } = controller;
   expect(handle).toHaveLength(4);
   const error = new Error('Database unavailable');
   error.stack = 'Error: Database unavailable\n    at driver (db.ts:12:3)';
   handle(error, request, response as unknown as Response, next);
   expect(logger.error).toHaveBeenCalledOnce();
   expect(logger.error.mock.calls[0][0]).toContain('Database unavailable');
   expect(logger.error.mock.calls[0][0]).toContain('driver');
   expect(response.status).toHaveBeenCalledWith(500);
   expect(response.json).toHaveBeenCalledWith({
      status: 'Error',
      message: 'Something went wrong!',
   });
});

test('logs the original cast failure and keeps its existing public 400 response', () => {
   vi.stubEnv('NODE_ENV', 'production');
   const { controller, logger, request, response, next } = fixture();
   controller.handle(
      new mongoose.Error.CastError('ObjectId', 'bad', '_id'),
      request,
      response as unknown as Response,
      next,
   );
   expect(logger.error.mock.calls[0][0]).toContain('CastError');
   expect(response.status).toHaveBeenCalledWith(400);
   expect(response.json).toHaveBeenCalledWith({ status: 'Fail', message: 'Invalid _id: bad.' });
});

test('development JSON diagnostics omit credentials and retain individual stack frames', () => {
   vi.stubEnv('NODE_ENV', 'development');
   const { controller, logger, request, response, next } = fixture();
   const error = Object.assign(new SyntaxError('invalid secret-password'), {
      statusCode: 400,
      type: 'entity.parse.failed',
      body: '{"password":"secret-password",}',
      stack: 'SyntaxError: invalid secret-password\n    at JSON.parse (<anonymous>)',
   });
   controller.handle(error, request, response as unknown as Response, next);
   const payload = response.json.mock.calls[0][0];
   expect(payload).toMatchObject({
      statusCode: 400,
      error: { name: 'SyntaxError', type: 'entity.parse.failed' },
      stack: ['at JSON.parse (<anonymous>)'],
   });
   expect(payload.message).toMatch(/invalid json/i);
   expect(JSON.stringify(payload)).not.toContain('secret-password');
   expect(logger.error.mock.calls[0][0]).not.toContain('secret-password');
});

test('wrapped errors log their cause through the injected logger without leaking it in JSON', () => {
   vi.stubEnv('NODE_ENV', 'production');
   const { controller, logger, request, response, next } = fixture();
   controller.handle(
      new AppError('Invalid or expired token', 401, new Error('signature failure')),
      request,
      response as unknown as Response,
      next as NextFunction,
   );
   expect(logger.error).toHaveBeenCalledOnce();
   expect(logger.error.mock.calls[0][0]).toContain('signature failure');
   expect(response.status).toHaveBeenCalledWith(401);
   expect(JSON.stringify(response.json.mock.calls[0][0])).not.toContain('signature failure');
});
