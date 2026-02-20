import { Request, Response, NextFunction } from 'express';
import { CustomError } from '../utils/helper';

// Global error handler middleware
export const errorHandlerMiddleware = (
  err: Error | CustomError,
  _req: Request,
  res: Response,
  _next: NextFunction // next must be present for Express to recognize it as an error handler
): void => {
  console.error(err); // Log the error for debugging purposes

  // Handle custom, operational errors
  if (err instanceof CustomError && err.isOperational) {
    res.status(err.statusCode).json({
      status: 'fail',
      message: err.message,
    });
    return;
  }

  // Handle all other unexpected/programming errors
  res.status(500).json({
    status: 'error',
    message: 'Something went wrong! Internal Server Error',
  });
};
