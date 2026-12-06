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

   async updateMyProfile(id: string, data: Record<string, any>, photo?: string) {
      if (data.password || data.passWordConfirm) {
         throw new AppError(
            'This route is not for password updated. Please use /change-password.',
            400,
         );
      }
      const update: Record<string, any> = {};
      for (const field of Object.keys(data)) {
         if (['email', 'name'].includes(field)) update[field] = data[field];
      }
      if (photo) update.photo = photo;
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
