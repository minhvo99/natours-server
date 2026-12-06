import { describe, expect, it, vi } from 'vitest';
import { NextFunction, Request, Response } from 'express';
import BookingController from './Booking.controller';

const setup = () => {
   const service = {
      createBooking: vi.fn(),
      getBooking: vi.fn(),
      getBookings: vi.fn(),
      updateOne: vi.fn(),
      deleteOne: vi.fn(),
   };
   const controller = new BookingController(service);
   const req = {
      params: { id: 'booking-id' },
      query: { paid: 'true' },
      body: { paid: true },
      user: { id: 'user-id', role: 'guest', email: 'private@example.com' },
   } as unknown as Request;
   const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as unknown as Response;
   const next = vi.fn();
   return { service, controller, req, res, next };
};

// catchAsync forwards asynchronously and does not return the handler promise.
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

describe('BookingController', () => {
   it.each([
      ['createBooking', 'createBooking', 201, 'Create a new Booking successfully!'],
      ['getBooking', 'getBooking', 200, 'Get Booking successfully!'],
      ['getAllBookings', 'getBookings', 200, 'Booking successfully!'],
      ['updateBooking', 'updateOne', 200, 'Update Booking successfully!'],
      ['deleteBooking', 'deleteOne', 204, undefined],
   ] as const)(
      'delegates detached %s and preserves its response',
      async (handler, method, status, message) => {
         const { service, controller, req, res, next } = setup();
         const result = method === 'getBookings' ? [{ id: 'booking-id' }] : { id: 'booking-id' };
         service[method].mockResolvedValue(result);
         await invoke(controller[handler], req, res, next);
         const actor = { id: 'user-id', role: 'guest' };
         const args =
            method === 'createBooking'
               ? [req.body, actor]
               : method === 'getBooking'
                 ? ['booking-id', actor]
                 : method === 'getBookings'
                   ? [req.query, actor]
                   : method === 'updateOne'
                     ? ['booking-id', req.body]
                     : ['booking-id'];
         expect(service[method]).toHaveBeenCalledExactlyOnceWith(...args);
         expect(res.status).toHaveBeenCalledWith(status);
         expect(res.json).toHaveBeenCalledWith(
            method === 'deleteOne'
               ? { messgage: 'Booking id: booking-id successfully!', data: null }
               : {
                    message,
                    ...(method === 'getBookings' ? { total: 1 } : {}),
                    data: method === 'updateOne' ? { booking: result } : result,
                 },
         );
         expect(next).not.toHaveBeenCalled();
      },
   );

   it('forwards service rejection without sending a response', async () => {
      const { service, controller, req, res, next } = setup();
      const error = new Error('booking rejected');
      service.createBooking.mockRejectedValue(error);
      await invoke(controller.createBooking, req, res, next);
      expect(next).toHaveBeenCalledWith(error);
      expect(res.json).not.toHaveBeenCalled();
   });
});
