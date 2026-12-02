import { Request } from 'express';
import mongoose from 'mongoose';
import Booking from '../model/Booking.model';
import Tour from '../model/Tour.model';
import User from '../model/User.model';
import { IUser } from '../constans/User';
import { deleteOne } from './HandleFactory';
import { catchAsync } from '../utils/catchAsync';
import AppError from '../utils/appError';
import APIFeature from '../utils/apiFeature';

const currentUser = (req: Request) => (req as Request & { user: IUser }).user;
const isStaff = (req: Request) => ['admin', 'lead-guide'].includes(currentUser(req).role);
const bookingScope = (req: Request) => (isStaff(req) ? {} : { user: currentUser(req).id });

export const createBooking = catchAsync(async (req, res) => {
   const allowed = isStaff(req) ? ['tour', 'user', 'startDate'] : ['tour', 'startDate'];
   if (!req.body || Object.keys(req.body).some((key) => !allowed.includes(key))) {
      throw new AppError(`Only ${allowed.join(', ')} can be provided`, 400);
   }
   const userId = isStaff(req) ? req.body.user : currentUser(req).id;
   if (!mongoose.isObjectIdOrHexString(req.body.tour) || !mongoose.isObjectIdOrHexString(userId)) {
      throw new AppError('A valid tour and user ID are required', 400);
   }
   const startDate = new Date(req.body.startDate);
   if (
      typeof req.body.startDate !== 'string' ||
      !Number.isFinite(startDate.getTime()) ||
      startDate <= new Date()
   ) {
      throw new AppError('A valid future departure date is required', 400);
   }

   const session = await mongoose.startSession();
   try {
      const booking = await session.withTransaction(
         async () => {
            // Serialize reservations for a tour so concurrent requests cannot take the same last seat.
            const locked = await Tour.updateOne(
               { _id: req.body.tour, secretTour: { $ne: true } },
               { $inc: { __v: 1 } },
               { session },
            );
            if (!locked.matchedCount) throw new AppError('Tour not found', 404);
            const [tour] = await Tour.find({ _id: req.body.tour })
               .select('price priceDiscount startDates maxGroupSize')
               .session(session);
            if (!tour?.startDates?.some((date) => date.getTime() === startDate.getTime())) {
               throw new AppError('This departure date is not available for the tour', 400);
            }
            const user = await User.findOne({ _id: userId, active: true })
               .select('_id')
               .session(session);
            if (!user) throw new AppError('Active user not found', 404);
            const price = tour.priceDiscount ?? tour.price;
            if (!Number.isFinite(price) || price < 0 || price > tour.price) {
               throw new AppError('Tour has an invalid booking price', 400);
            }
            // Legacy reservations need a date before their seats can be counted safely.
            if (
               await Booking.countDocuments({ tour: tour._id, startDate: null }).session(session)
            ) {
               throw new AppError(
                  'Existing bookings need departure dates before accepting new bookings',
                  409,
               );
            }
            const booked = await Booking.countDocuments({ tour: tour._id, startDate }).session(
               session,
            );
            if (
               !Number.isInteger(tour.maxGroupSize) ||
               tour.maxGroupSize <= 0 ||
               booked >= tour.maxGroupSize
            ) {
               throw new AppError('This departure is fully booked', 409);
            }
            const [created] = await Booking.create(
               [{ tour: tour._id, user: user._id, startDate, price, paid: false }],
               { session },
            );
            return created;
         },
         { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
      );
      res.status(201).json({ message: 'Create a new Booking successfully!', data: booking });
   } finally {
      await session.endSession();
   }
});

export const getBooking = catchAsync(async (req, res) => {
   const booking = await Booking.findOne({ _id: req.params.id, ...bookingScope(req) });
   if (!booking) throw new AppError('No Booking found with that ID', 404);
   res.status(200).json({ message: 'Get Booking successfully!', data: booking });
});

export const getAllBookings = catchAsync(async (req, res) => {
   const page = Number(req.query.page ?? 1);
   const limit = Number(req.query.limit ?? 100);
   if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isSafeInteger((page - 1) * limit)
   ) {
      throw new AppError(
         'page must be a positive integer and limit must be between 1 and 100',
         400,
      );
   }
   const feature = new APIFeature(Booking.find(), req.query)
      .filter()
      .sort()
      .limitFields()
      .paginate();
   const bookings = await feature.query.and([bookingScope(req)]);
   res.status(200).json({
      message: 'Booking successfully!',
      total: bookings.length,
      data: bookings,
   });
});

export const updateBooking = catchAsync(async (req, res) => {
   if (!req.body || Object.keys(req.body).length !== 1 || typeof req.body.paid !== 'boolean') {
      throw new AppError(
         'Only a boolean paid field can be updated; recreate the booking to change its departure or owner',
         400,
      );
   }
   const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { paid: req.body.paid },
      {
         new: true,
         runValidators: true,
      },
   );
   if (!booking) throw new AppError('Booking not found', 404);
   res.status(200).json({ message: 'Update Booking successfully!', data: { booking } });
});

export const deleteBooking = deleteOne(Booking, 'Booking');
