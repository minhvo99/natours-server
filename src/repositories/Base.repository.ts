import type { Document, Model, RootFilterQuery } from 'mongoose';
import APIFeature from '../utils/apiFeature';
import AppError from '../utils/appError';

export class BaseRepository<T extends Document> {
   constructor(
      protected readonly model: Model<T>,
      protected readonly resourceName: string,
   ) {}

   async createOne(data: Record<string, unknown>): Promise<T> {
      return this.model.create(data);
   }

   async getOne(id: string, populate = ''): Promise<T> {
      const query = this.model.findById(id);
      if (populate) query.populate(populate);
      const document = await query;
      if (!document) {
         throw new AppError(`No ${this.resourceName} found with that ID`, 404);
      }
      return document;
   }

   async updateOne(id: string, data: Record<string, unknown>): Promise<T> {
      if (Object.keys(data).length === 0) {
         throw new AppError(`${this.resourceName} to update can not be empty!`, 400);
      }
      const document = await this.model.findByIdAndUpdate(id, data, {
         new: true,
         runValidators: true,
      });
      if (!document) throw new AppError(`${this.resourceName} not found`, 404);
      return document;
   }

   async deleteOne(id: string): Promise<T> {
      const document = await this.model.findByIdAndDelete(id);
      if (!document) throw new AppError('No document found with that ID', 404);
      return document;
   }

   async getAll(
      query: Record<string, unknown> = {},
      filter: RootFilterQuery<T> = {},
   ): Promise<T[]> {
      const feature = new APIFeature(this.model.find(filter), query)
         .filter()
         .sort()
         .limitFields()
         .paginate();
      return feature.query;
   }
}

export default BaseRepository;
