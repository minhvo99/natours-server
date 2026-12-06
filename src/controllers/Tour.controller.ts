import { Request, Response, NextFunction } from 'express';
import multer, { FileFilterCallback } from 'multer';
import AppError from '../utils/appError';
import { catchAsync } from '../utils/catchAsync';
import type TourService from '../services/Tour/Tour.service';
import type { TourImages } from '../services/Tour/Tour.service';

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

export default class TourController {
   constructor(
      private readonly service: Pick<
         TourService,
         | 'getAll'
         | 'getOne'
         | 'createOne'
         | 'updateOne'
         | 'deleteOne'
         | 'getTourStats'
         | 'getMonthlyPlan'
         | 'getTourWithin'
         | 'getDistances'
      >,
   ) {}

   uploadTourImage = upload.fields([
      { name: 'imageCover', maxCount: 1 },
      { name: 'images', maxCount: 3 },
   ]);

   aliasTopTours = (req: Request, res: Response, next: NextFunction) => {
      req.query.limit = '5';
      req.query.sort = '-ratingsAverage,price';
      req.query.fields = 'name,price,ratingsAverage,summary,difficulty';
      next();
   };

   getAllTour = catchAsync(async (req, res) => {
      const tours = await this.service.getAll(req.query);
      res.status(200).json({
         message: 'Get all tour successfully!',
         total: tours.length,
         data: tours,
      });
   });

   getTourbyId = catchAsync(async (req, res) => {
      const tour = await this.service.getOne(req.params.id as string);
      res.status(200).json({ message: 'Get Tour successfully!', data: tour });
   });

   createTour = catchAsync(async (req, res) => {
      const tour = await this.service.createOne(req.body);
      res.status(201).json({ message: 'Create a new Tour successfully!', data: tour });
   });

   updateTour = catchAsync(async (req, res) => {
      const tour = await this.service.updateOne(
         req.params.id as string,
         req.body,
         req.files as TourImages | undefined,
      );
      res.status(200).json({ message: 'Update Tour successfully!', data: { tour } });
   });

   deleteTour = catchAsync(async (req, res) => {
      await this.service.deleteOne(req.params.id as string);
      res.status(204).json({
         messgage: `Delete tour id: ${req.params.id} successfully!`,
         data: null,
      });
   });

   getTourStast = catchAsync(async (req, res) => {
      const stats = await this.service.getTourStats();
      res.status(200).json({ message: 'Get tour stast successfully!', data: stats });
   });

   getMonthlyPlan = catchAsync(async (req, res) => {
      const plan = await this.service.getMonthlyPlan(req.params.year as string);
      res.status(200).json({
         message: 'Get monthly plan successfully!',
         total: plan.length,
         data: plan,
      });
   });

   getTourWithin = catchAsync(async (req, res) => {
      const { distance, latlng, unit } = req.params;
      const tours = await this.service.getTourWithin(
         distance as string,
         latlng as string,
         unit as string,
      );
      res.status(200).json({ message: 'success', data: { tours } });
   });

   getDistances = catchAsync(async (req, res) => {
      const { latlng, unit } = req.params;
      const distance = await this.service.getDistances(latlng as string, unit as string);
      res.status(200).json({ message: 'success', data: { distance } });
   });
}
