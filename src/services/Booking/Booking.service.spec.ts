import { beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import Tour from '../../model/Tour.model';
import User from '../../model/User.model';
import BookingService from './Booking.service';

const id = '507f1f77bcf86cd799439011';
const actor = { id, role: 'guest' };
const body = () => ({ tour: id, startDate: '2099-01-01T00:00:00.000Z' });
const model = {
   create: vi.fn(),
   countDocuments: vi.fn(),
   findOne: vi.fn(),
   find: vi.fn(),
   findByIdAndUpdate: vi.fn(),
};
let service: BookingService;
let session: any;
let tour: any;
const inSession = (result: any) => ({
   select: vi.fn().mockReturnThis(),
   session: vi.fn().mockResolvedValue(result),
});
beforeEach(() => {
   vi.restoreAllMocks();
   vi.resetAllMocks();
   service = new BookingService(model as any);
   session = { withTransaction: vi.fn(async (callback: any) => callback()), endSession: vi.fn() };
   vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
   tour = {
      _id: id,
      price: 100,
      priceDiscount: 80,
      maxGroupSize: 3,
      startDates: [new Date(body().startDate)],
   };
   vi.spyOn(Tour, 'updateOne').mockResolvedValue({ matchedCount: 1 } as any);
   vi.spyOn(Tour, 'find').mockImplementation(() => inSession([tour]) as any);
   vi.spyOn(User, 'findOne').mockImplementation(() => inSession({ _id: id }) as any);
   model.countDocuments.mockImplementation(() => inSession(0));
   model.create.mockResolvedValue([{ id: 'booking' }]);
});
describe('BookingService', () => {
   it('uses its default model', () => expect(new BookingService()).toBeInstanceOf(BookingService));
   it('reserves with server pricing and serializes access inside a transaction', async () => {
      expect(await service.createBooking(body(), actor)).toEqual({ id: 'booking' });
      expect(Tour.updateOne).toHaveBeenCalledWith(
         { _id: id, secretTour: { $ne: true } },
         { $inc: { __v: 1 } },
         { session },
      );
      expect(model.create).toHaveBeenCalledWith(
         [{ tour: id, user: id, startDate: new Date(body().startDate), price: 80, paid: false }],
         { session },
      );
      expect(session.endSession).toHaveBeenCalledOnce();
      expect(session.withTransaction).toHaveBeenCalledWith(expect.any(Function), {
         readConcern: { level: 'snapshot' },
         writeConcern: { w: 'majority' },
      });
   });
   it('allows staff to choose an owner and falls back to the tour price', async () => {
      tour.priceDiscount = undefined;
      await service.createBooking({ ...body(), user: id }, { id, role: 'admin' });
      expect(model.create.mock.calls[0][0][0].price).toBe(100);
   });
   it.each([undefined, { ...body(), paid: true }, { ...body(), user: id }])(
      'rejects untrusted customer fields %o',
      async (data) => {
         await expect(service.createBooking(data as any, actor)).rejects.toMatchObject({
            statusCode: 400,
         });
         expect(mongoose.startSession).not.toHaveBeenCalled();
      },
   );
   it.each([{ tour: 'bad', startDate: body().startDate }, body()])(
      'requires valid tour and owner IDs',
      async (data) => {
         await expect(
            service.createBooking(data, { id: 'bad', role: 'guest' }),
         ).rejects.toMatchObject({ statusCode: 400 });
      },
   );
   it.each(['invalid', '2000-01-01', 4070908800000, undefined])(
      'rejects invalid departure %s',
      async (startDate) => {
         await expect(service.createBooking({ ...body(), startDate }, actor)).rejects.toMatchObject(
            { statusCode: 400 },
         );
      },
   );
   it('rejects missing tours and ends the session', async () => {
      vi.mocked(Tour.updateOne).mockResolvedValue({ matchedCount: 0 } as any);
      await expect(service.createBooking(body(), actor)).rejects.toMatchObject({ statusCode: 404 });
      expect(session.endSession).toHaveBeenCalledOnce();
   });
   it.each([undefined, { startDates: undefined }, { startDates: [] }])(
      'requires an offered departure %o',
      async (result) => {
         vi.mocked(Tour.find).mockImplementation(() => inSession([result]) as any);
         await expect(service.createBooking(body(), actor)).rejects.toMatchObject({
            statusCode: 400,
         });
         expect(session.endSession).toHaveBeenCalledOnce();
      },
   );
   it('requires an active user', async () => {
      vi.mocked(User.findOne).mockImplementation(() => inSession(null) as any);
      await expect(service.createBooking(body(), actor)).rejects.toMatchObject({ statusCode: 404 });
   });
   it.each([NaN, -1, 101])('rejects invalid server prices %s', async (price) => {
      tour.priceDiscount = price;
      await expect(service.createBooking(body(), actor)).rejects.toMatchObject({ statusCode: 400 });
   });
   it('blocks legacy reservations without dates', async () => {
      model.countDocuments.mockReturnValueOnce(inSession(1));
      await expect(service.createBooking(body(), actor)).rejects.toMatchObject({ statusCode: 409 });
   });
   it.each([0, 1.5, 3])('rejects unavailable capacity %s', async (capacity) => {
      tour.maxGroupSize = capacity;
      model.countDocuments.mockReturnValueOnce(inSession(0)).mockReturnValueOnce(inSession(3));
      await expect(service.createBooking(body(), actor)).rejects.toMatchObject({ statusCode: 409 });
   });
   it('propagates write failures and releases its session', async () => {
      model.create.mockRejectedValue(new Error('write failed'));
      await expect(service.createBooking(body(), actor)).rejects.toThrow('write failed');
      expect(session.endSession).toHaveBeenCalledOnce();
   });
   it('propagates failure to acquire a session', async () => {
      vi.mocked(mongoose.startSession).mockRejectedValue(new Error('offline'));
      await expect(service.createBooking(body(), actor)).rejects.toThrow('offline');
   });
   it('scopes customer reads and permits staff reads', async () => {
      model.findOne.mockResolvedValue({ id });
      expect(await service.getBooking(id, actor)).toEqual({ id });
      expect(model.findOne).toHaveBeenLastCalledWith({ _id: id, user: id });
      await service.getBooking(id, { id, role: 'lead-guide' });
      expect(model.findOne).toHaveBeenLastCalledWith({ _id: id });
      model.findOne.mockResolvedValue(null);
      await expect(service.getBooking(id, actor)).rejects.toMatchObject({ statusCode: 404 });
   });
   it('applies scope after user filters to prevent owner-filter bypass', async () => {
      const query: any = {
         find: vi.fn().mockReturnThis(),
         sort: vi.fn().mockReturnThis(),
         select: vi.fn().mockReturnThis(),
         skip: vi.fn().mockReturnThis(),
         limit: vi.fn().mockReturnThis(),
         and: vi.fn().mockResolvedValue([{ id }]),
      };
      model.find.mockReturnValue(query);
      expect(await service.getBookings({ user: 'someone-else' }, actor)).toEqual([{ id }]);
      expect(query.find).toHaveBeenCalledWith({ user: 'someone-else' });
      expect(query.and).toHaveBeenCalledWith([{ user: id }]);
      await service.getBookings({}, { id, role: 'admin' });
      expect(query.and).toHaveBeenLastCalledWith([{}]);
   });
   it('rejects invalid pagination', async () => {
      model.find.mockReturnValue({
         find: vi.fn().mockReturnThis(),
         sort: vi.fn().mockReturnThis(),
         select: vi.fn().mockReturnThis(),
      });
      await expect(service.getBookings({ page: 0 }, actor)).rejects.toMatchObject({
         statusCode: 400,
      });
   });
   it.each([undefined, {}, { paid: 'yes' }, { paid: true, price: 1 }])(
      'rejects invalid booking updates %o',
      async (data) => {
         await expect(service.updateOne(id, data as any)).rejects.toMatchObject({
            statusCode: 400,
         });
         expect(model.findByIdAndUpdate).not.toHaveBeenCalled();
      },
   );
   it('only updates paid with validators', async () => {
      model.findByIdAndUpdate.mockResolvedValue({ paid: false });
      expect(await service.updateOne(id, { paid: false })).toEqual({ paid: false });
      expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
         id,
         { paid: false },
         { returnDocument: 'after', runValidators: true },
      );
      model.findByIdAndUpdate.mockResolvedValue(null);
      await expect(service.updateOne(id, { paid: true })).rejects.toMatchObject({
         statusCode: 404,
      });
   });
});
