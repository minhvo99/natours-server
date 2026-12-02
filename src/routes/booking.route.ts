import express from 'express';
import { authorization, restrictTo } from '../controllers/Auth.controller';
import {
   createBooking,
   deleteBooking,
   getAllBookings,
   getBooking,
   updateBooking,
} from '../controllers/Booking.controller';

const bookingRoute = express.Router();

bookingRoute.use(authorization);
bookingRoute.route('/').get(getAllBookings).post(createBooking);

bookingRoute
   .route('/:id')
   .get(getBooking)
   .patch(restrictTo('admin', 'lead-guide'), updateBooking)
   .delete(restrictTo('admin', 'lead-guide'), deleteBooking);

export default bookingRoute;
