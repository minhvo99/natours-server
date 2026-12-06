import { Request, Response, NextFunction } from 'express';
import type ReviewService from '../services/Review/Review.service';
import { catchAsync } from '../utils/catchAsync';

export default class ReviewController {
   constructor(
      private readonly service: Pick<
         ReviewService,
         'getReviews' | 'prepareCreate' | 'getOne' | 'createOne' | 'updateOne' | 'deleteOne'
      >,
   ) {}

   getAllReviews = catchAsync(async (req, res) => {
      const review = await this.service.getReviews(req.query, req.params.id as string | undefined);
      res.status(200).json({
         message: 'Get all review successfully!',
         total: review.length,
         data: review,
      });
   });

   setUserandIdUser = (req: Request, res: Response, next: NextFunction) => {
      req.body = this.service.prepareCreate(
         req.body,
         req.params.id as string,
         (req as any).user.id,
      );
      next();
   };

   getReviewById = catchAsync(async (req, res) => {
      const review = await this.service.getOne(req.params.id as string);
      res.status(200).json({ message: 'Get review successfully!', data: review });
   });

   createReview = catchAsync(async (req, res) => {
      const review = await this.service.createOne(req.body);
      res.status(201).json({ message: 'Create a new Review successfully!', data: review });
   });

   updateReview = catchAsync(async (req, res) => {
      const review = await this.service.updateOne(req.params.id as string, req.body);
      res.status(200).json({ message: 'Update Review successfully!', data: { tour: review } });
   });

   deleteReview = catchAsync(async (req, res) => {
      await this.service.deleteOne(req.params.id as string);
      res.status(204).json({
         messgage: `Delete a veview id: ${req.params.id} successfully!`,
         data: null,
      });
   });
}
