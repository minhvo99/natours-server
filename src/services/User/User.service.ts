import { Model } from 'mongoose';
import { IUser } from '../../constans/User';
import User from '../../model/User.model';
import BaseRepository from '../../repositories/Base.repository';
import AppError from '../../utils/appError';

export class UserService extends BaseRepository<IUser> {
   constructor(model: Model<IUser> = User) {
      super(model, 'get user');
   }

   async getAllUsers() {
      return this.model.find({ active: { $ne: false } });
   }

   async updateMyProfile(id: string, data: Record<string, unknown>, photo?: string) {
      if (data.password || data.passWordConfirm) {
         throw new AppError(
            'This route is not for password updated. Please use /change-password.',
            400,
         );
      }
      const update: Partial<Pick<IUser, 'email' | 'name' | 'photo'>> = {};
      for (const field of ['email', 'name'] as const) {
         const value = data[field];
         if (value === undefined) continue;
         if (typeof value !== 'string') {
            throw new AppError(`Profile ${field} must be a string.`, 400);
         }
         update[field] = value;
      }
      if (typeof photo === 'string') {
         if (photo) update.photo = photo;
      } else if (photo !== undefined) {
         throw new AppError('Photo filename must be a string.', 400);
      }
      return this.model.findByIdAndUpdate(id, update, {
         returnDocument: 'after',
         runValidators: true,
      });
   }

   async deactivateAccount(id: string) {
      const user = await this.model.findByIdAndUpdate(id, { active: false });
      if (!user) throw new AppError(`User with id ${id} does not exist`, 404);
      return user;
   }

   async activeAccount(email: string) {
      const user = await this.model.findOneAndUpdate({ email }, { active: true });
      if (!user) throw new AppError(`User with email ${email} does not exist`, 404);
      return user;
   }
}

export default UserService;
