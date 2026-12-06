import mongoose, { Model } from 'mongoose';
import Tour from '../../model/Tour.model';
import { ITour } from '../../constans/Tour';
import BaseRepository from '../../repositories/Base.repository';
import AppError from '../../utils/appError';
import logger from '../../logger/winston';
import { earthRadiusIsKm, earthRadiusIsMi } from '../../constans/constant';
import sharp from 'sharp';
import { mkdir, unlink, writeFile } from 'node:fs/promises';

export type TourImages = { imageCover?: { buffer: Buffer }[]; images?: { buffer: Buffer }[] };
const writeTourImage = async (file: { buffer: Buffer }, filename: string) => {
   let image: Buffer;
   try {
      image = await sharp(file.buffer).resize(2000, 1333).jpeg({ quality: 90 }).toBuffer();
   } catch {
      throw new AppError('Invalid image. Please upload a decodable image file.', 400);
   }
   await writeFile(`publict/tours/${filename}`, image);
};

const reSizeTourImages = async (
   id: string,
   data: Record<string, any>,
   files: TourImages | undefined,
   uploaded: string[],
) => {
   if (!files?.imageCover && !files?.images) return;
   await mkdir('publict/tours', { recursive: true });
   const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
   if (files.imageCover) {
      data.imageCover = `tour-${id}-${uniqueSuffix}-cover.jpeg`;
      uploaded.push(data.imageCover);
      await writeTourImage(files.imageCover[0], data.imageCover);
   }
   if (files.images) {
      data.images = [];
      // Finish each write before cleanup can start after a later image fails.
      for (const [idx, file] of files.images.entries()) {
         const fileName = `tour-${id}-${uniqueSuffix}-${idx + 1}.jpeg`;
         uploaded.push(fileName);
         await writeTourImage(file, fileName);
         data.images.push(fileName);
      }
   }
};

export class TourService extends BaseRepository<ITour> {
   constructor(model: Model<ITour> = Tour) {
      super(model, 'Tour');
   }

   override getOne(id: string, populate = 'reviews') {
      return super.getOne(id, populate);
   }

   override async updateOne(
      id: string,
      data: Record<string, any>,
      files?: TourImages,
   ): Promise<ITour> {
      const keys = Object.keys(data ?? {});
      const hasImages = Boolean(files?.imageCover?.length || files?.images?.length);
      if (
         (!keys.length && !hasImages) ||
         keys.some(
            (key) =>
               !this.model.schema.path(key) || ['_id', '__v', 'createdAt', 'slug'].includes(key),
         )
      ) {
         throw new AppError('Provide only editable tour fields', 400);
      }
      const tour = await this.model.findById(id).setOptions({ includeSecretTours: true });
      if (!tour) throw new AppError('Tour not found', 404);
      const uploaded: string[] = [];
      try {
         await reSizeTourImages(id, data, files, uploaded);
         tour.set(data);
         await tour.save();
      } catch (error) {
         await Promise.all(
            uploaded.map(async (filename) => {
               try {
                  await unlink(`publict/tours/${filename}`);
               } catch (cleanupError) {
                  if ((cleanupError as NodeJS.ErrnoException).code !== 'ENOENT') {
                     logger.error(
                        `Failed to remove uploaded tour image ${filename}: ${cleanupError}`,
                     );
                  }
               }
            }),
         );
         if (error instanceof mongoose.Error.VersionError) {
            throw new AppError('Tour changed during this update. Reload and try again.', 409);
         }
         throw error;
      }
      return tour;
   }

   async getTourStats() {
      const stast = await this.model.aggregate([
         {
            $match: { ratingsAverage: { $gte: 4.5 } },
         },
         {
            $group: {
               _id: { $toUpper: '$difficulty' },
               numTours: { $sum: 1 },
               numRatings: { $sum: '$ratingsQuantity' },
               avgRating: { $avg: '$ratingsAverage' },
               avgPrice: { $avg: '$price' },
               minPrice: { $min: '$price' },
               maxPrice: { $max: '$price' },
            },
         },
         {
            $sort: { avgPrice: 1 },
         },
      ]);
      return stast;
   }

   async getMonthlyPlan(yearInput: string) {
      const year = Number(yearInput);
      const plan = await this.model.aggregate([
         {
            $unwind: '$startDates',
         },
         {
            $match: {
               $expr: {
                  $and: [
                     { $gte: [{ $toDate: '$startDates' }, new Date(`${year}-01-01`)] },
                     { $lte: [{ $toDate: '$startDates' }, new Date(`${year}-12-31`)] },
                  ],
               },
            },
         },
         {
            $group: {
               _id: { $month: { $toDate: '$startDates' } },
               numTourStarts: { $sum: 1 },
               tours: { $push: '$name' },
            },
         },
         {
            $addFields: { month: '$_id' },
         },
         {
            $project: { _id: 0 },
         },
         {
            $sort: { numTourStarts: -1 },
         },
         {
            $limit: 12,
         },
      ]);
      return plan;
   }

   async getTourWithin(distance: string, latlng: string, unit: string) {
      const [lat, lng] = latlng.split(',');
      if (!lat || !lng) {
         throw new AppError('Please provide latitude and logtitude in the format lat,lng.', 400);
      }
      const radius =
         unit === 'mi' ? Number(distance) / earthRadiusIsMi : Number(distance) / earthRadiusIsKm;
      const tours = await this.model.find({
         startLocation: {
            $geoWithin: {
               $centerSphere: [[lng, lat], radius],
            },
         },
      });
      return tours;
   }

   async getDistances(latlng: string, unit: string) {
      const [lat, lng] = latlng.split(',');
      if (!lat || !lng) {
         throw new AppError('Please provide latitude and logtitude in the format lat,lng.', 400);
      }
      // convert meter to miles:
      const multiplier = unit === 'mi' ? 0.000621371 : 0.001;

      const distance = await this.model.aggregate([
         {
            $geoNear: {
               near: {
                  type: 'Point',
                  coordinates: [Number(lng), Number(lat)],
               },
               distanceField: 'distance',
               distanceMultiplier: multiplier,
            },
         },
         {
            $project: {
               distance: 1,
               name: 1,
            },
         },
      ]);
      return distance;
   }
}

export default TourService;
