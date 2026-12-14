import { Router } from 'express';

export default class AppRoutes {
   readonly router = Router();

   constructor(
      auth: Router,
      tours: Router,
      users: Router,
      reviews: Router,
      bookings: Router,
      blogs: Router,
   ) {
      this.router.use('', auth);
      this.router.use('/tour', tours);
      this.router.use('/user', users);
      this.router.use('/review', reviews);
      this.router.use('/bookings', bookings);
      this.router.use('/blog', blogs);
   }
}
