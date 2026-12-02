import { Request } from 'express';
import AppError from './appError';

export default class APIFeature {
   query: any;
   queryString: any | Request;

   constructor(query: any, queryString: any | Request) {
      this.query = query;
      this.queryString = queryString;
   }

   filter() {
      const queryObj = { ...this.queryString };
      const excludedFields = ['page', 'sort', 'limit', 'fields'];
      excludedFields.forEach((el) => delete queryObj[el]);

      let queryStr = JSON.stringify(queryObj);
      queryStr = queryStr.replace(/\b(gte|gt|lte|lt)\b/g, (match) => `$${match}`);

      this.query.find(JSON.parse(queryStr));
      return this;
   }
   sort() {
      if (typeof this.queryString?.sort === 'string' && this.queryString.sort) {
         const sortBy = this.queryString.sort.split(',').join(' ');
         this.query = this.query.sort(sortBy);
      } else {
         this.query = this.query.sort('-__v -createdAt');
      }
      return this;
   }

   limit() {
      if (typeof this.queryString?.fields === 'string' && this.queryString.fields) {
         const fields = this.queryString.fields.split(',').join(' ');
         this.query = this.query.select(fields);
      } else {
         this.query = this.query.select('-__v');
      }
      return this;
   }

   limitFields() {
      if (typeof this.queryString?.fields === 'string' && this.queryString.fields) {
         const fields = this.queryString.fields.split(',').join(' ');
         this.query = this.query.select(fields);
      } else {
         this.query = this.query.select('-__v');
      }
      return this;
   }

   paginate() {
      const page = Number(this.queryString.page ?? 1);
      const limit = Number(this.queryString.limit ?? 100);
      const skip = (page - 1) * limit;
      if (
         !Number.isSafeInteger(page) ||
         page < 1 ||
         !Number.isInteger(limit) ||
         limit < 1 ||
         limit > 100 ||
         !Number.isSafeInteger(skip)
      ) {
         throw new AppError(
            'page must be a positive integer and limit must be between 1 and 100',
            400,
         );
      }
      this.query = this.query.skip(skip).limit(limit);

      return this;
   }
}
