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

   async updateOwnedReview(id: string, data: Record<string, unknown>, userId: string) {
      if (!userId) throw new AppError('Authentication required', 401);
      const fields = Object.keys(data);
      if (!fields.length || fields.some((field) => field !== 'review' && field !== 'rating')) {
         throw new AppError('Only review and rating can be updated', 400);
      }
      const review = await this.model.findOneAndUpdate(
         { _id: id, user: userId },
         { $set: { review: data.review, rating: data.rating } },
         { returnDocument: 'after', runValidators: true },
      );
      if (!review) throw new AppError('No review found with that ID', 404);
      return review;
   }

   async deleteOwnedReview(id: string, userId: string) {
      if (!userId) throw new AppError('Authentication required', 401);
      const review = await this.model.findOneAndDelete({ _id: id, user: userId });
      if (!review) throw new AppError('No review found with that ID', 404);
      return review;
   }
}
