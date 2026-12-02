import express, { Request, Response, NextFunction } from 'express';
import Tour from '../model/Tour.model';
import logger from '../logger/winston';
import { deleteOne, createOne, getOne, getAll } from './HandleFactory';
import AppError from '../utils/appError';
import { earthRadiusIsKm, earthRadiusIsMi } from '../constans/constant';
import multer, { FileFilterCallback } from 'multer';
import sharp from 'sharp';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { catchAsync } from '../utils/catchAsync';

const multerStorage = multer.memoryStorage();

const multerFilter = (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
   if (file.mimetype.startsWith('image/')) {
      cb(null, true);
   } else {
      cb(new AppError('Not an image! Please upload only imaged.', 400));
   }
};

const upload = multer({
   storage: multerStorage,
   fileFilter: multerFilter,
   limits: { fileSize: 5 * 1024 * 1024, files: 4 },
});

export const uploadTourImage = upload.fields([
   { name: 'imageCover', maxCount: 1 },
   { name: 'images', maxCount: 3 },
]);

const writeTourImage = async (file: Express.Multer.File, filename: string) => {
   let image: Buffer;
   try {
      image = await sharp(file.buffer).resize(2000, 1333).jpeg({ quality: 90 }).toBuffer();
   } catch {
      throw new AppError('Invalid image. Please upload a decodable image file.', 400);
   }
   await writeFile(`publict/tours/${filename}`, image);
};

const reSizeTourImages = async (req: Request, uploaded: string[]) => {
   const files = req.files as
      | { imageCover?: Express.Multer.File[]; images?: Express.Multer.File[] }
      | undefined;
   if (!files?.imageCover && !files?.images) return;
   await mkdir('publict/tours', { recursive: true });
   const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
   if (files.imageCover) {
      req.body.imageCover = `tour-${req.params.id}-${uniqueSuffix}-cover.jpeg`;
      uploaded.push(req.body.imageCover);
      await writeTourImage(files.imageCover[0], req.body.imageCover);
   }
   if (files.images) {
      req.body.images = [];
      // Finish each write before cleanup can start after a later image fails.
      for (const [idx, file] of files.images.entries()) {
         const fileName = `tour-${req.params.id}-${uniqueSuffix}-${idx + 1}.jpeg`;
         uploaded.push(fileName);
         await writeTourImage(file, fileName);
         req.body.images.push(fileName);
      }
   }
};

export const aliasTopTours = (req: Request, res: Response, next: NextFunction) => {
   req.query.limit = '5';
   req.query.sort = '-ratingsAverage,price';
   req.query.fields = 'name,price,ratingsAverage,summary,difficulty';
   next();
};

export const getAllTour = getAll(Tour, 'Get all tour');

export const getTourbyId = getOne(Tour, 'Tour', 'reviews');

export const createTour = createOne(Tour, 'Tour');

export const updateTour = catchAsync(async (req, res) => {
   const keys = Object.keys(req.body ?? {});
   const files = req.files as Record<string, Express.Multer.File[]> | undefined;
   const hasImages = Boolean(files?.imageCover?.length || files?.images?.length);
   if (
      (!keys.length && !hasImages) ||
      keys.some(
         (key) => !Tour.schema.path(key) || ['_id', '__v', 'createdAt', 'slug'].includes(key),
      )
   ) {
      throw new AppError('Provide only editable tour fields', 400);
   }
   const tour = await Tour.findById(req.params.id).setOptions({ includeSecretTours: true });
   if (!tour) throw new AppError('Tour not found', 404);
   const uploaded: string[] = [];
   try {
      await reSizeTourImages(req, uploaded);
      tour.set(req.body);
      await tour.save();
   } catch (error) {
      await Promise.all(
         uploaded.map(async (filename) => {
            try {
               await unlink(`publict/tours/${filename}`);
            } catch (cleanupError) {
               if ((cleanupError as NodeJS.ErrnoException).code !== 'ENOENT') {
                  logger.error(`Failed to remove uploaded tour image ${filename}: ${cleanupError}`);
               }
            }
         }),
      );
      if (error instanceof mongoose.Error.VersionError) {
         throw new AppError('Tour changed during this update. Reload and try again.', 409);
      }
      throw error;
   }
   res.status(200).json({ message: 'Update Tour successfully!', data: { tour } });
});

export const deleteTour = deleteOne(Tour, 'Delete tour');

export const getTourStast = async (req: Request, res: Response, next: NextFunction) => {
   try {
      const stast = await Tour.aggregate([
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
      res.status(200).json({
         message: 'Get tour stast successfully!',
         data: stast,
      });
   } catch (error) {
      logger.error(`Get tour stats error: ${error}`);
      next(error);
   }
};

export const getMonthlyPlan = async (req: Request, res: Response, next: NextFunction) => {
   try {
      const year = (req.params.year as any) * 1;
      const plan = await Tour.aggregate([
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
      res.status(200).json({
         message: 'Get monthly plan successfully!',
         total: plan.length,
         data: plan,
      });
   } catch (error) {
      logger.error(`Get Monthly plan error: ${error}`);
      next(error);
   }
};

export const getTourWithin = async (
   req: Request<{ distance: string; latlng: string; unit: string }>,
   res: Response,
   next: NextFunction,
) => {
   try {
      ///tours-within/:distance/center/:latlng/unit/:unit
      const { distance, latlng, unit } = req.params;
      const [lat, lng] = latlng.split(',');
      if (!lat || !lng) {
         return next(
            new AppError('Please provide latitude and logtitude in the format lat,lng.', 400),
         );
      }
      const radius =
         unit === 'mi' ? Number(distance) / earthRadiusIsMi : Number(distance) / earthRadiusIsKm;
      const tours = await Tour.find({
         startLocation: {
            $geoWithin: {
               $centerSphere: [[lng, lat], radius],
            },
         },
      });
      res.status(200).json({
         message: 'success',
         data: { tours },
      });
   } catch (error) {
      logger.error(`Fail to get tour within: ${error}`);
      next(error);
   }
};

export const getDistances = async (
   req: Request<{ latlng: string; unit: string }>,
   res: Response,
   next: NextFunction,
) => {
   try {
      const { latlng, unit } = req.params;
      const [lat, lng] = latlng.split(',');
      if (!lat || !lng) {
         return next(
            new AppError('Please provide latitude and logtitude in the format lat,lng.', 400),
         );
      }
      // convert meter to miles:
      const multiplier = unit === 'mi' ? 0.000621371 : 0.001;

      const distance = await Tour.aggregate([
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
      res.status(200).json({
         message: 'success',
         data: { distance },
      });
   } catch (error) {
      logger.error(`Fail to get distance: ${error}`);
      next(error);
   }
};
