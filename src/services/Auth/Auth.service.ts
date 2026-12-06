import { IUser } from '../../constans/User';
import UserService from '../User/User.service';
import AppError from '../../utils/appError';
import { signToken } from '../../utils/auth';
import jwt, { JwtPayload, Secret } from 'jsonwebtoken';
import Email from '../../utils/email';
import crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import bcrypt from 'bcryptjs';

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const secret = process.env.JWT_SECRET_KEY as Secret;

export class AuthService extends UserService {
   private createTokens(user: IUser) {
      const tokens = signToken(user);
      user.password = undefined as any;
      return tokens;
   }

   async signUp(data: Record<string, any>, welcomeURL: string) {
      const user = await this.createOne({
         name: data.name,
         email: data.email,
         password: data.password,
         passWordConfirm: data.passWordConfirm,
         passWordChangeAt: data.passWordChangeAt || null,
      });
      await new Email(user, welcomeURL).sendWelcome();
      return this.createTokens(user);
   }

   async logIn(email: string, password: string) {
      if (!email || !password) throw new AppError('Please provice email and password!', 400);
      const user = await this.model.findOne({ email }).select('+password +active');
      if (!user || !(await user.correctPassword(password, user.password))) {
         throw new AppError('Incorrect email or password', 401);
      }
      if (!user.active) {
         await bcrypt.compare(password, '$2a$10$invalidinvalidinvalidinvalidinvalid');
         throw new AppError('User account is inactive or does not exist.', 404);
      }
      return this.createTokens(user);
   }

   async loginWithGoogle(idToken: string) {
      let payload;
      try {
         const ticket = await client.verifyIdToken({
            idToken,
            audience: process.env.GOOGLE_CLIENT_ID,
         });
         payload = ticket.getPayload();
      } catch (error) {
         throw new AppError('Google authentication failed', 401, error);
      }
      if (!payload) throw new AppError('Invalid Google token', 401);
      const { name, email, picture, exp } = payload;
      if (exp * 1000 < Date.now()) throw new AppError('Google token has expired', 401);
      try {
         let user: IUser | null = await this.model.findOne({ email });
         if (!user) {
            user = await this.createOne({
               name,
               email,
               password: 'google-auth',
               passWordConfirm: 'google-auth',
               passWordChangeAt: null,
               photo: picture,
            });
         }
         return this.createTokens(user);
      } catch (error) {
         throw new AppError('Google authentication failed', 401, error);
      }
   }

   async authorize(token: string) {
      if (!token) throw new AppError('You are not logged in!', 401);
      let decoded: JwtPayload;
      try {
         decoded = jwt.verify(token, secret) as JwtPayload;
      } catch (error) {
         throw new AppError('Invalid or expired token', 401, error);
      }
      const user = await this.model.findById(decoded.id).select('+active');
      if (!user) throw new AppError('The user belonging to this token does no longer exits', 401);
      if (!user.active)
         throw new AppError('Your account has been deactivated. Please contact support.', 403);
      if (user.changePasswordAfter(decoded.iat as number)) {
         throw new AppError('User recently changed password! Please log in again.', 401);
      }
      return user;
   }

   restrictTo(role: string, roles: string[]) {
      if (!roles.includes(role)) throw new AppError('You do not have permission.', 403);
   }

   async forgotPassWord(email: string, resetBaseURL: string) {
      const user = await this.model.findOne({ email });
      if (!user) throw new AppError('There is no user with email address.', 404);
      const resetToken = user.createPasswordResetToken();
      await user.save({ validateBeforeSave: false });
      try {
         await new Email(user, `${resetBaseURL}/${resetToken}`).sendPassWordReset();
      } catch (error) {
         await user.save({ validateBeforeSave: false });
         user.passWordResetToken = undefined;
         user.passWordResetExpires = undefined;
         throw new AppError('There was an error sending the email. Try again later!', 500, error);
      }
   }

   async resetPassWord(token: string, password: string, passWordConfirm: string) {
      const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
      const user = await this.model.findOne({
         passWordResetToken: hashedToken,
         passWordResetExpires: { $gt: Date.now() },
      });
      if (!user) throw new AppError('Token is invalid or has expired!', 400);
      user.password = password;
      user.passWordConfirm = passWordConfirm;
      user.passWordResetToken = undefined;
      user.passWordResetExpires = undefined;
      await user.save({ validateBeforeSave: false });
      return this.createTokens(user);
   }

   async updatePassword(
      id: string,
      currentPassword: string,
      password: string,
      passWordConfirm: string,
   ) {
      const user = (await this.model.findById(id).select('+password')) as IUser;
      if (!(await user.correctPassword(currentPassword, user.password))) {
         throw new AppError('Your current password is wrong', 401);
      }
      user.password = password;
      user.passWordConfirm = passWordConfirm;
      await user.save();
      return this.createTokens(user);
   }
}

export default AuthService;
