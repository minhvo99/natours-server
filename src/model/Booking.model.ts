import mongoose from 'mongoose';
import { Query } from 'mongoose';
import { IBooking } from '../constans/Booking';

const bookingSchema = new mongoose.Schema<IBooking>({
   tour: {
      type: mongoose.Schema.ObjectId,
      ref: 'Tour',
      required: [true, 'Booking must belong to a Tour!'],
   },
   user: {
      type: mongoose.Schema.ObjectId,
      ref: 'User',
      required: [true, 'Booking must belong to a User!'],
   },
   price: {
      type: Number,
      required: [true, 'Booking must have a price'],
      min: [0, 'Booking price cannot be negative'],
      validate: [Number.isFinite, 'Booking price must be finite'],
   },
   startDate: {
      type: Date,
      required: [true, 'Booking must have a departure date'],
   },
   createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
   },
   paid: {
      type: Boolean,
      default: false,
   },
});

bookingSchema.index({ tour: 1, startDate: 1 });
bookingSchema.index({ user: 1, createdAt: -1 });

bookingSchema.pre(['find', 'findOne'], function (this: Query<unknown, unknown>, next) {
   this.populate({ path: 'user', select: 'name email photo' }).populate({
      path: 'tour',
      select: 'name',
   });
   next();
});

const Booking = mongoose.model<IBooking>('Booking', bookingSchema);

export default Booking;
