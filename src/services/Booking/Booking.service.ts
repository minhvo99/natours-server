import mongoose, { Model } from 'mongoose';
import Booking from '../../model/Booking.model';
import Tour from '../../model/Tour.model';
import User from '../../model/User.model';
import { IBooking } from '../../constans/Booking';
import BaseRepository from '../../repositories/Base.repository';
import AppError from '../../utils/appError';
import APIFeature from '../../utils/apiFeature';

type BookingActor = { id: string; role: string };

export default class BookingService extends BaseRepository<IBooking> {
   constructor(model: Model<IBooking> = Booking) {
      super(model, 'Booking');
   }

   private isStaff(actor: BookingActor) {
      return ['admin', 'lead-guide'].includes(actor.role);
   }

   private scope(actor: BookingActor) {
      return this.isStaff(actor) ? {} : { user: actor.id };
   }

   async createBooking(body: Record<string, any>, actor: BookingActor) {
      const allowed = this.isStaff(actor) ? ['tour', 'user', 'startDate'] : ['tour', 'startDate'];
      if (!body || Object.keys(body).some((key) => !allowed.includes(key))) {
         throw new AppError(`Only ${allowed.join(', ')} can be provided`, 400);
      }
      const userId = this.isStaff(actor) ? body.user : actor.id;
      if (!mongoose.isObjectIdOrHexString(body.tour) || !mongoose.isObjectIdOrHexString(userId)) {
         throw new AppError('A valid tour and user ID are required', 400);
      }
      const startDate = new Date(body.startDate);
      if (
         typeof body.startDate !== 'string' ||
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
                  { _id: body.tour, secretTour: { $ne: true } },
                  { $inc: { __v: 1 } },
                  { session },
               );
               if (!locked.matchedCount) throw new AppError('Tour not found', 404);
               const [tour] = await Tour.find({ _id: body.tour })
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
                  await this.model
                     .countDocuments({ tour: tour._id, startDate: null })
                     .session(session)
               ) {
                  throw new AppError(
                     'Existing bookings need departure dates before accepting new bookings',
                     409,
                  );
               }
               const booked = await this.model
                  .countDocuments({ tour: tour._id, startDate })
                  .session(session);
               if (
                  !Number.isInteger(tour.maxGroupSize) ||
                  tour.maxGroupSize <= 0 ||
                  booked >= tour.maxGroupSize
               ) {
                  throw new AppError('This departure is fully booked', 409);
               }
               const [created] = await this.model.create(
                  [{ tour: tour._id, user: user._id, startDate, price, paid: false }],
                  { session },
               );
               return created;
            },
            { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
         );
         return booking;
      } finally {
         await session.endSession();
      }
   }

   async getBooking(id: string, actor: BookingActor) {
      const booking = await this.model.findOne({ _id: id, ...this.scope(actor) });
      if (!booking) throw new AppError('No Booking found with that ID', 404);
      return booking;
   }

   async getBookings(query: Record<string, any>, actor: BookingActor): Promise<IBooking[]> {
      const feature = new APIFeature(this.model.find(), query)
         .filter()
         .sort()
         .limitFields()
         .paginate();
      return feature.query.and([this.scope(actor)]);
   }

   async updateOne(id: string, body: Record<string, any>): Promise<IBooking> {
      if (!body || Object.keys(body).length !== 1 || typeof body.paid !== 'boolean') {
         throw new AppError(
            'Only a boolean paid field can be updated; recreate the booking to change its departure or owner',
            400,
         );
      }
      return super.updateOne(id, { paid: body.paid });
   }
}
