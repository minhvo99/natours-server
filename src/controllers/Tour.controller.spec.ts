import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import TourController from './Tour.controller';

const cases = [
   [
      'getAllTour',
      'getAll',
      [{ limit: '3' }],
      ['tour'],
      200,
      { message: 'Get all tour successfully!', total: 1, data: ['tour'] },
   ],
   [
      'getTourbyId',
      'getOne',
      ['tour-id'],
      'tour',
      200,
      { message: 'Get Tour successfully!', data: 'tour' },
   ],
   [
      'createTour',
      'createOne',
      [{ price: 20 }],
      'tour',
      201,
      { message: 'Create a new Tour successfully!', data: 'tour' },
   ],
   [
      'updateTour',
      'updateOne',
      ['tour-id', { price: 20 }, { imageCover: [{ buffer: Buffer.from('image') }] }],
      'tour',
      200,
      { message: 'Update Tour successfully!', data: { tour: 'tour' } },
   ],
   [
      'deleteTour',
      'deleteOne',
      ['tour-id'],
      'tour',
      204,
      { messgage: 'Delete tour id: tour-id successfully!', data: null },
   ],
   [
      'getTourStast',
      'getTourStats',
      [],
      ['stats'],
      200,
      { message: 'Get tour stast successfully!', data: ['stats'] },
   ],
   [
      'getMonthlyPlan',
      'getMonthlyPlan',
      ['2026'],
      ['plan'],
      200,
      { message: 'Get monthly plan successfully!', total: 1, data: ['plan'] },
   ],
   [
      'getTourWithin',
      'getTourWithin',
      ['100', '10,20', 'km'],
      ['tour'],
      200,
      { message: 'success', data: { tours: ['tour'] } },
   ],
   [
      'getDistances',
      'getDistances',
      ['10,20', 'km'],
      ['distance'],
      200,
      { message: 'success', data: { distance: ['distance'] } },
   ],
] as const;

const request = () =>
   ({
      params: { id: 'tour-id', year: '2026', distance: '100', latlng: '10,20', unit: 'km' },
      query: { limit: '3' },
      body: { price: 20 },
      files: { imageCover: [{ buffer: Buffer.from('image') }] },
   }) as unknown as Request;

const fakeService = () => ({
   getAll: vi.fn(),
   getOne: vi.fn(),
   createOne: vi.fn(),
   updateOne: vi.fn(),
   deleteOne: vi.fn(),
   getTourStats: vi.fn(),
   getMonthlyPlan: vi.fn(),
   getTourWithin: vi.fn(),
   getDistances: vi.fn(),
});

describe('TourController dependency injection', () => {
   it.each(cases)(
      '%s uses its injected service when detached',
      async (handlerName, method, args, result, status, body) => {
         const service = fakeService();
         service[method].mockResolvedValue(result);
         const handler = new TourController(service)[handlerName];
         const json = vi.fn();
         const response = { status: vi.fn().mockReturnValue({ json }) };
         const next = vi.fn();
         handler(request(), response as unknown as Response, next);
         await vi.waitFor(() => expect(json).toHaveBeenCalledWith(body));
         expect(service[method]).toHaveBeenCalledWith(...args);
         expect(response.status).toHaveBeenCalledWith(status);
         expect(next).not.toHaveBeenCalled();
      },
   );

   it.each(cases)('%s forwards service failures to next', async (handlerName, method) => {
      const service = fakeService();
      const error = new Error('service failure');
      service[method].mockRejectedValue(error);
      const handler = new TourController(service)[handlerName];
      const next = vi.fn<NextFunction>();
      const status = vi.fn();
      handler(request(), { status } as unknown as Response, next);
      await vi.waitFor(() => expect(next).toHaveBeenCalledWith(error));
      expect(status).not.toHaveBeenCalled();
   });

   it('keeps injected services isolated between controllers', async () => {
      const first = fakeService();
      const second = fakeService();
      first.getOne.mockResolvedValue('first');
      second.getOne.mockResolvedValue('second');
      const json = vi.fn();
      const response = { status: vi.fn().mockReturnValue({ json }) } as unknown as Response;
      const a = new TourController(first).getTourbyId;
      const b = new TourController(second).getTourbyId;
      a(request(), response, vi.fn());
      b(request(), response, vi.fn());
      await vi.waitFor(() => expect(json).toHaveBeenCalledTimes(2));
      expect(json).toHaveBeenNthCalledWith(1, { message: 'Get Tour successfully!', data: 'first' });
      expect(json).toHaveBeenNthCalledWith(2, {
         message: 'Get Tour successfully!',
         data: 'second',
      });
   });

   it('preserves alias query overrides and other filters', () => {
      const req = request();
      req.query.difficulty = 'easy';
      const next = vi.fn();
      const alias = new TourController(fakeService()).aliasTopTours;
      alias(req, {} as Response, next);
      expect(req.query).toEqual({
         limit: '5',
         sort: '-ratingsAverage,price',
         fields: 'name,price,ratingsAverage,summary,difficulty',
         difficulty: 'easy',
      });
      expect(next).toHaveBeenCalledOnce();
   });
});
