import { Request, Response, NextFunction, RequestHandler } from 'express';
import type AuthService from '../services/Auth/Auth.service';

type AuthControllerService = Pick<
   AuthService,
   | 'signUp'
   | 'logIn'
   | 'loginWithGoogle'
   | 'authorize'
   | 'restrictTo'
   | 'forgotPassWord'
   | 'resetPassWord'
   | 'updatePassword'
   | 'activeAccount'
>;

export default class AuthController {
   constructor(private readonly authService: AuthControllerService) {}

   signUp = async (req: Request, res: Response, next: NextFunction) => {
      try {
         const tokens = await this.authService.signUp(
            req.body,
            `${req.protocol}://${req.get('host')}/api/v1/user/me`,
         );
         res.status(201).json(tokens);
      } catch (error) {
         next(error);
      }
   };

   logIn = async (req: Request, res: Response, next: NextFunction) => {
      try {
         const tokens = await this.authService.logIn(req.body.email, req.body.password);
         res.status(200).json(tokens);
      } catch (error) {
         next(error);
      }
   };

   loginWithGoogle = async (req: Request, res: Response, next: NextFunction) => {
      try {
         const tokens = await this.authService.loginWithGoogle(req.body.idToken);
         res.status(200).json(tokens);
      } catch (error) {
         next(error);
      }
   };

   authorization = async (req: Request, res: Response, next: NextFunction) => {
      try {
         let token = '';
         if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
            token = req.headers.authorization.split(' ')[1];
         }
         (req as any).user = await this.authService.authorize(token);
         next();
      } catch (error) {
         next(error);
      }
   };

   restrictTo = (...roles: string[]): RequestHandler => {
      return (req: Request, res: Response, next: NextFunction) => {
         try {
            this.authService.restrictTo((req as any).user.role, roles);
            next();
         } catch (error) {
            next(error);
         }
      };
   };

   forgotPassWord = async (req: Request, res: Response, next: NextFunction) => {
      try {
         await this.authService.forgotPassWord(
            req.body.email,
            `${req.protocol}://${req.get('host')}/api/v1/reset-password`,
         );
         res.status(200).json({ status: 'success', message: 'Token sent to mail!' });
      } catch (error) {
         next(error);
      }
   };

   resetPassWord = async (req: Request<{ token: string }>, res: Response, next: NextFunction) => {
      try {
         const tokens = await this.authService.resetPassWord(
            req.params.token,
            req.body.password,
            req.body.passWordConfirm,
         );
         res.status(200).json(tokens);
      } catch (error) {
         next(error);
      }
   };

   updatePassword = async (req: Request, res: Response, next: NextFunction) => {
      try {
         const tokens = await this.authService.updatePassword(
            (req as any).user.id,
            req.body.passWordCurrent,
            req.body.password,
            req.body.passWordConfirm,
         );
         res.status(200).json(tokens);
      } catch (error) {
         next(error);
      }
   };

   activeAccount = async (req: Request, res: Response, next: NextFunction) => {
      try {
         const result = await this.authService.activeAccount(req.body.email);
         res.status(200).json({
            message: `User with email ${req.body.email} activated successfully!`,
            data: result,
         });
      } catch (error) {
         next(error);
      }
   };
}
