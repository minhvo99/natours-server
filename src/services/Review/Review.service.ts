import { Model } from 'mongoose';
import Review from '../../model/Review.model';
import { IReview } from '../../constans/Review';
import BaseRepository from '../../repositories/Base.repository';
import AppError from '../../utils/appError';

export default class ReviewService extends BaseRepository<IReview> {
   constructor(model: Model<IReview> = Review) {
      super(model, 'Review');
   }

   async getOne(id: string, populate = ''): Promise<IReview> {
      const query = this.model.findById(id);
      if (populate) query.populate(populate);
      const review = await query;
      if (!review) throw new AppError('No review found with that ID', 404);
      return review;
   }

   prepareCreate(body: Record<string, any>, tourId: string | undefined, userId: string) {
      return { ...body, tour: body.tour || tourId, user: userId };
   }

   getReviews(query: Record<string, any>, tourId?: string) {
      return this.getAll(query, tourId ? { tour: tourId } : {});
   }
}
