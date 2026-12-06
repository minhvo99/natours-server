import { Request } from 'express';
import { IUser } from '../constans/User';
import type BookingService from '../services/Booking/Booking.service';
import { catchAsync } from '../utils/catchAsync';

const currentUser = (req: Request) => {
   const user = (req as Request & { user: IUser }).user;
   return { id: user.id as string, role: user.role };
};

export default class BookingController {
   constructor(
      private readonly service: Pick<
         BookingService,
         'createBooking' | 'getBooking' | 'getBookings' | 'updateOne' | 'deleteOne'
      >,
   ) {}

   createBooking = catchAsync(async (req, res) => {
      const booking = await this.service.createBooking(req.body, currentUser(req));
      res.status(201).json({ message: 'Create a new Booking successfully!', data: booking });
   });

   getBooking = catchAsync(async (req, res) => {
      const booking = await this.service.getBooking(req.params.id as string, currentUser(req));
      res.status(200).json({ message: 'Get Booking successfully!', data: booking });
   });

   getAllBookings = catchAsync(async (req, res) => {
      const bookings = await this.service.getBookings(req.query, currentUser(req));
      res.status(200).json({
         message: 'Booking successfully!',
         total: bookings.length,
         data: bookings,
      });
   });

   updateBooking = catchAsync(async (req, res) => {
      const booking = await this.service.updateOne(req.params.id as string, req.body);
      res.status(200).json({ message: 'Update Booking successfully!', data: { booking } });
   });

   deleteBooking = catchAsync(async (req, res) => {
      await this.service.deleteOne(req.params.id as string);
      res.status(204).json({
         messgage: `Booking id: ${req.params.id} successfully!`,
         data: null,
      });
   });
}
