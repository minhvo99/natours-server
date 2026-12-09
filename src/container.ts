import AuthController from './controllers/Auth.controller';
import UserController from './controllers/User.controller';
import TourController from './controllers/Tour.controller';
import ReviewController from './controllers/Review.controller';
import BookingController from './controllers/Booking.controller';
import BlogController from './controllers/Blog.controller';
import ErrorController from './controllers/Error.controller';
import AuthService from './services/Auth/Auth.service';
import UserService from './services/User/User.service';
import TourService from './services/Tour/Tour.service';
import ReviewService from './services/Review/Review.service';
import BookingService from './services/Booking/Booking.service';
import BlogService from './services/Blog/Blog.service';
import User from './model/User.model';
import Tour from './model/Tour.model';
import Review from './model/Review.model';
import Booking from './model/Booking.model';
import Blog from './model/Blog.model';
import AuthRoute from './routes/auth.route';
import UserRoute from './routes/user.route';
import TourRoute from './routes/tour.route';
import ReviewRoute from './routes/review.route';
import BookingRoute from './routes/booking.route';
import BlogRoute from './routes/blog.route';
import AppRoutes from './routes';
import logger from './logger/winston';

export function createDependencies() {
   const auth = new AuthController(new AuthService(User));
   const users = new UserController(new UserService(User));
   const tours = new TourController(new TourService(Tour));
   const reviews = new ReviewController(new ReviewService(Review));
   const bookings = new BookingController(new BookingService(Booking));
   const blogs = new BlogController(new BlogService(Blog));

   const reviewRoute = new ReviewRoute(reviews, auth);
   const routes = new AppRoutes(
      new AuthRoute(auth).router,
      new TourRoute(tours, auth, reviewRoute.router).router,
      new UserRoute(users, auth).router,
      reviewRoute.router,
      new BookingRoute(bookings, auth).router,
      new BlogRoute(blogs, auth).router,
   );
   const errors = new ErrorController(logger);

   return { router: routes.router, errorHandler: errors.handle };
}
