import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReviewService from './Review.service';

const model = {
   create: vi.fn(),
   find: vi.fn(),
   findById: vi.fn(),
   findByIdAndUpdate: vi.fn(),
   findByIdAndDelete: vi.fn(),
};
let service: ReviewService;
beforeEach(() => {
   vi.resetAllMocks();
   service = new ReviewService(model as any);
});
describe('ReviewService', () => {
   it('uses the production model by default', () =>
      expect(new ReviewService()).toBeInstanceOf(ReviewService));
   it('prepares a nested review with the authenticated owner', () => {
      expect(service.prepareCreate({ review: 'great', user: 'forged' }, 'tour', 'owner')).toEqual({
         review: 'great',
         tour: 'tour',
         user: 'owner',
      });
      expect(service.prepareCreate({ tour: 'explicit' }, 'nested', 'owner')).toEqual({
         tour: 'explicit',
         user: 'owner',
      });
   });
   it('lists all reviews or filters by the nested tour', async () => {
      const query: any = {
         find: vi.fn().mockReturnThis(),
         sort: vi.fn().mockReturnThis(),
         select: vi.fn().mockReturnThis(),
         skip: vi.fn().mockReturnThis(),
         limit: vi.fn().mockResolvedValue([{ rating: 4 }]),
      };
      model.find.mockReturnValue(query);
      expect(await service.getReviews({ sort: 'rating' }, 'tour')).toEqual([{ rating: 4 }]);
      expect(model.find).toHaveBeenLastCalledWith({ tour: 'tour' });
      expect(query.sort).toHaveBeenCalledWith('rating');
      await service.getReviews({});
      expect(model.find).toHaveBeenLastCalledWith({});
      query.limit.mockRejectedValue(new Error('offline'));
      await expect(service.getReviews({})).rejects.toThrow('offline');
   });
   it('preserves review CRUD through its repository', async () => {
      const review = { review: 'great', rating: 5 };
      model.create.mockResolvedValue(review);
      expect(await service.createOne(review)).toEqual(review);
      expect(model.create).toHaveBeenCalledWith(review);
      model.findById.mockResolvedValue(review);
      expect(await service.getOne('id')).toEqual(review);
      model.findByIdAndUpdate.mockResolvedValue(review);
      expect(await service.updateOne('id', { rating: 5 })).toEqual(review);
      expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
         'id',
         { rating: 5 },
         { returnDocument: 'after', runValidators: true },
      );
      model.findByIdAndDelete.mockResolvedValue(review);
      expect(await service.deleteOne('id')).toEqual(review);
   });
   it('can populate related review records', async () => {
      const query = { populate: vi.fn(), then: (resolve: any) => resolve({ rating: 5 }) };
      model.findById.mockReturnValue(query);
      expect(await service.getOne('id', 'tour')).toEqual({ rating: 5 });
      expect(query.populate).toHaveBeenCalledWith('tour');
   });
   it('rejects empty updates and missing reviews', async () => {
      await expect(service.updateOne('id', {})).rejects.toMatchObject({ statusCode: 400 });
      model.findById.mockResolvedValue(null);
      await expect(service.getOne('id')).rejects.toMatchObject({ statusCode: 404 });
      model.findByIdAndUpdate.mockResolvedValue(null);
      await expect(service.updateOne('id', { rating: 4 })).rejects.toMatchObject({
         statusCode: 404,
      });
      model.findByIdAndDelete.mockResolvedValue(null);
      await expect(service.deleteOne('id')).rejects.toMatchObject({ statusCode: 404 });
   });
   it('propagates rejected writes', async () => {
      model.create.mockRejectedValue(new Error('duplicate review'));
      await expect(service.createOne({})).rejects.toThrow('duplicate review');
   });
});
