class AppError extends Error {
   message: string;
   statusCode: number;
   status: string;
   isOperational: boolean;
   readonly cause?: unknown;

   constructor(message: string, statusCode: number, cause?: unknown) {
      super(message);
      Object.defineProperty(this, 'cause', { value: cause, enumerable: false });
      this.message = message;
      this.statusCode = statusCode;
      this.status = `${statusCode}`.startsWith('4') ? 'Fail' : 'Error';
      this.isOperational = true;

      Error.captureStackTrace(this, this.constructor);
   }
}

export default AppError;
