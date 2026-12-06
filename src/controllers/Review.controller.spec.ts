import { describe, expect, it, vi } from 'vitest';
import { NextFunction, Request, Response } from 'express';
import ReviewController from './Review.controller';

const setup = () => {
   const service = {
      prepareCreate: vi.fn(),
      getReviews: vi.fn(),
      getOne: vi.fn(),
      createOne: vi.fn(),
      updateOwnedReview: vi.fn(),
      deleteOwnedReview: vi.fn(),
   };
   const controller = new ReviewController(service);
   const req = {
      params: { id: 'nested-tour-id' },
      query: { rating: '5' },
      body: { review: 'Great', user: 'untrusted-user' },
      user: { id: 'actor-id' },
   } as unknown as Request;
   const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as unknown as Response;
   const next = vi.fn();
   return { service, controller, req, res, next };
};
const invoke = async (
   handler: (req: Request, res: Response, next: NextFunction) => void,
   req: Request,
   res: Response,
   next: NextFunction,
) => {
   handler(req, res, next);
   await Promise.resolve();
   await Promise.resolve();
};

describe('ReviewController', () => {
   it('passes the body, nested tour, and authenticated actor to preparation before creation', async () => {
      const { service, controller, req, res, next } = setup();
      const originalBody = req.body;
      const prepared = { ...req.body, tour: 'nested-tour-id', user: 'actor-id' };
      service.prepareCreate.mockReturnValue(prepared);
      service.createOne.mockResolvedValue({ id: 'review-id' });
      const prepare = controller.setUserandIdUser;
      prepare(req, res, next);
      expect(service.prepareCreate).toHaveBeenCalledExactlyOnceWith(
         originalBody,
         'nested-tour-id',
         'actor-id',
      );
      expect(req.body).toBe(prepared);
      expect(next).toHaveBeenCalledExactlyOnceWith();
      await invoke(controller.createReview, req, res, next);
      expect(service.createOne).toHaveBeenCalledExactlyOnceWith(prepared);
   });

   it.each([
      ['getAllReviews', 'getReviews', 200, 'Get all review successfully!'],
      ['getReviewById', 'getOne', 200, 'Get review successfully!'],
      ['createReview', 'createOne', 201, 'Create a new Review successfully!'],
      ['updateReview', 'updateOwnedReview', 200, 'Update Review successfully!'],
      ['deleteReview', 'deleteOwnedReview', 204, undefined],
   ] as const)(
      'delegates detached %s and preserves its response',
      async (handler, method, status, message) => {
         const { service, controller, req, res, next } = setup();
         const result = method === 'getReviews' ? [{ id: 'review-id' }] : { id: 'review-id' };
         service[method].mockResolvedValue(result);
         await invoke(controller[handler], req, res, next);
         const args =
            method === 'getReviews'
               ? [req.query, 'nested-tour-id']
               : method === 'createOne'
                 ? [req.body]
                 : method === 'updateOwnedReview'
                   ? ['nested-tour-id', req.body, 'actor-id']
                   : method === 'deleteOwnedReview'
                     ? ['nested-tour-id', 'actor-id']
                     : ['nested-tour-id'];
         expect(service[method]).toHaveBeenCalledExactlyOnceWith(...args);
         expect(res.status).toHaveBeenCalledWith(status);
         expect(res.json).toHaveBeenCalledWith(
            method === 'deleteOwnedReview'
               ? { messgage: 'Delete a veview id: nested-tour-id successfully!', data: null }
               : {
                    message,
                    ...(method === 'getReviews' ? { total: 1 } : {}),
                    data: method === 'updateOwnedReview' ? { tour: result } : result,
                 },
         );
         expect(next).not.toHaveBeenCalled();
      },
   );

   it('forwards service rejection without sending a response', async () => {
      const { service, controller, req, res, next } = setup();
      const error = new Error('review rejected');
      service.updateOwnedReview.mockRejectedValue(error);
      await invoke(controller.updateReview, req, res, next);
      expect(next).toHaveBeenCalledWith(error);
      expect(res.json).not.toHaveBeenCalled();
   });
});
