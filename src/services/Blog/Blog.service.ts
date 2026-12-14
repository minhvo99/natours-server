import { Model } from 'mongoose';
import Blog from '../../model/Blog.model';
import { IBlog } from '../../constans/Blog';
import BaseRepository from '../../repositories/Base.repository';
import AppError from '../../utils/appError';

export default class BlogService extends BaseRepository<IBlog> {
   constructor(model: Model<IBlog> = Blog) {
      super(model, 'Blog');
   }

   getPublished(query: Record<string, any>) {
      // APIFeature chains client filters onto the base query and same-key
      // conditions override, so status must never pass through from clients.
      const { status: _status, ...safeQuery } = query;
      return this.getAll(safeQuery, { status: 'published' });
   }

   async getPublishedBySlug(slug: string): Promise<IBlog> {
      const blog = await this.model.findOne({ slug, status: 'published' });
      if (!blog) throw new AppError('No Blog found with that slug', 404);
      return blog;
   }
}
