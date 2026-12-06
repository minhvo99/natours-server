import type UserService from '../services/User/User.service';
import { Request, Response, NextFunction } from 'express';
import AppError from '../utils/appError';
import multer, { FileFilterCallback } from 'multer';
import sharp from 'sharp';

const multerStorage = multer.memoryStorage();

const multerFilter = (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
   if (file.mimetype.startsWith('image')) {
      cb(null, true);
   } else {
      cb(new AppError('Not an image! Please upload only imaged.', 400));
   }
};

const upload = multer({
   storage: multerStorage,
   fileFilter: multerFilter,
});

export default class UserController {
   constructor(
      private readonly userService: Pick<
         UserService,
         'getAllUsers' | 'getOne' | 'updateMyProfile' | 'deactivateAccount'
      >,
   ) {}

   uploadUserPhoto = upload.single('photo');

   reSizephoto = async (req: Request, res: Response, next: NextFunction) => {
      try {
         if (!req.file) return next();
         const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
         req.file.filename = `user-${(req as any).user.id}-${uniqueSuffix}.jpeg`;
         await sharp(req.file.buffer)
            .resize(500, 500)
            .toFormat('jpeg')
            .jpeg({ quality: 90 })
            .toFile(`publics/imgs/${req.file.filename}`);
         next();
      } catch (error) {
         next(error);
      }
   };
   getAllUsers = async (req: Request, res: Response, next: NextFunction) => {
      try {
         const users = await this.userService.getAllUsers();
         res.status(200).json({
            message: 'Get all users successfully!',
            total: users.length,
            data: users,
         });
      } catch (error) {
         next(error);
      }
   };

   getUserbyId = async (req: Request, res: Response, next: NextFunction) => {
      try {
         const user = await this.userService.getOne(req.params.id as string);
         res.status(200).json({ message: 'Get get user successfully!', data: user });
      } catch (error) {
         next(error);
      }
   };

   getCurrentUser = (req: Request, res: Response, next: NextFunction) => {
      req.params.id = (req as any).user.id;
      next();
   };

   updateMyProfile = async (req: Request, res: Response, next: NextFunction) => {
      try {
         const user = await this.userService.updateMyProfile(
            (req as any).user.id,
            req.body,
            req.file?.filename,
         );

         res.status(200).json({
            status: 'success',
            user,
         });
      } catch (error) {
         next(error);
      }
   };

   deleteUser = async (req: Request, res: Response, next: NextFunction) => {
      try {
         await this.userService.deactivateAccount((req as any).user.id);

         res.status(204).json({
            message: `User with id ${(req as any).user.id} deleted successfully!`,
            data: null,
         });
      } catch (error) {
         next(error);
      }
   };
}
