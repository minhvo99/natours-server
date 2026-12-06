import type { Request, Response, NextFunction } from 'express';
import type { Logger } from 'winston';
import AppError from '../utils/appError';

export default class ErrorController {
   constructor(private readonly logger: Pick<Logger, 'error'>) {}

   private errorDetails(err: any) {
      const message =
         err.type === 'entity.parse.failed'
            ? 'Invalid JSON body. Use double quotes and remove trailing commas.'
            : err.message;
      const stack = err.stack
         ?.split('\n')
         .filter((line: string) => /^\s+at /.test(line))
         .map((line: string) => line.trim());
      return { message, stack };
   }

   private logError(err: any, req: Request, statusCode: number) {
      const original = err.cause instanceof Error ? err.cause : err;
      const { message, stack } = this.errorDetails(original);
      const path = (req.route?.path || req.path).replace(/(\/reset-password\/)[^/]+/gi, '$1:token');
      this.logger.error(
         `${req.method} ${path} → ${statusCode} ${original.name}: ${message}\n${stack?.join('\n') || ''}`,
      );
   }

   private sendErrorDev(err: any, req: Request, res: Response) {
      const { message, stack } = this.errorDetails(err);
      return res.status(err.statusCode).json({
         status: err.statusCode < 500 ? 'Fail' : 'Error',
         statusCode: err.statusCode,
         error: { name: err.name, type: err.type },
         message,
         stack,
      });
   }

   private sendErrorProd(err: any, req: Request, res: Response) {
      if (err.isOperational) {
         return res.status(err.statusCode).json({
            status: err.status,
            message: err.message,
         });
      } else {
         return res.status(500).json({
            status: 'Error',
            message: 'Something went wrong!',
         });
      }
   }

   private handleCastErrorDB(err: any) {
      const message = `Invalid ${err.path}: ${err.value}.`;
      return new AppError(message, 400);
   }

   private handleDuplicateFieldsDB(err: any) {
      const value = err.errorResponse.errmsg.match(/(["'])(\\?.)*?\1/)[0];
      const message = `Duplicate field value: ${value}. Please use another value!`;
      return new AppError(message, 400);
   }

   private handleValidationErrorDB(err: any) {
      const errors = Object.values(err.errors).map((el: any) => el.message);

      const message = `Invalid input data. ${errors.join('. ')}`;
      return new AppError(message, 400);
   }

   private handleJwtError() {
      return new AppError('Invalid token. Please login again!', 401);
   }

   private handleExpiredToken() {
      return new AppError('Expired token. Please login again!', 403);
   }

   readonly handle = (err: any, req: Request, res: Response, next: NextFunction) => {
      const originalError = err;
      if (err.name === 'MulterError') {
         err =
            err.code === 'LIMIT_FILE_SIZE'
               ? new AppError('Image must be at most 5 MiB', 413)
               : new AppError('Invalid file upload', 400);
      }
      err.statusCode = err.statusCode || 500;
      err.status = err.status || 'Error';

      if (process.env.NODE_ENV === 'development') {
         this.logError(originalError, req, err.statusCode);
         this.sendErrorDev(err, req, res);
      } else if (process.env.NODE_ENV === 'production') {
         let error = JSON.parse(JSON.stringify(err));
         if (error.name === 'CastError') error = this.handleCastErrorDB(error);
         if (error.code === 11000) error = this.handleDuplicateFieldsDB(error);
         if (error.name === 'ValidationError') error = this.handleValidationErrorDB(error);
         if (error.name === 'JsonWebTokenError') error = this.handleJwtError();
         if (error.name === 'TokenExpiredError') error = this.handleExpiredToken();
         this.logError(originalError, req, error.isOperational ? error.statusCode : 500);
         this.sendErrorProd(error, req, res);
      }
   };
}
