import { expect, test } from 'vitest';
import { setTimeout } from 'node:timers/promises';
import { Types } from 'mongoose';
import Booking from '../src/model/Booking.model';

const input = () => ({
   tour: new Types.ObjectId(),
   user: new Types.ObjectId(),
   price: 497,
   startDate: new Date('2035-06-19T09:00:00.000Z'),
});

test('a new booking is unpaid and keeps its departure date', () => {
   const booking = new Booking(input());
   expect(booking.validateSync()).toBeUndefined();
   expect(booking.paid).toBe(false);
   expect(booking.startDate.toISOString()).toBe('2035-06-19T09:00:00.000Z');
});

test('bookings reject negative/non-finite prices and missing departure dates', () => {
   for (const price of [-1, Infinity, -Infinity, NaN]) {
      expect(new Booking({ ...input(), price }).validateSync()?.errors.price).toBeDefined();
   }
   const booking = new Booking({ ...input(), startDate: undefined });
   expect(booking.validateSync()?.errors.startDate).toBeDefined();
});

test('each booking gets its own creation time', async () => {
   const first = new Booking(input());
   await setTimeout(10);
   const second = new Booking(input());
   expect(second.createdAt.getTime()).toBeGreaterThan(first.createdAt.getTime());
});
