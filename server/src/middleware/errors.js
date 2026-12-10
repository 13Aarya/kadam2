import multer from 'multer';
import mongoose from 'mongoose';
import { ApiError } from '../lib/errors.js';

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  let error = err;
  if (err instanceof mongoose.Error.CastError) error = new ApiError(404, 'NOT_FOUND', 'That item does not exist or is private.');
  else if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') error = new ApiError(413, 'FILE_TOO_LARGE', 'Files can be up to 25 MB.');
  else if (err.type === 'entity.parse.failed') error = new ApiError(400, 'INVALID_INPUT', 'The request was not valid JSON.');
  else if (!(err instanceof ApiError)) {
    console.error(err);
    error = new ApiError(500, 'SERVER_ERROR', 'Something failed on our side. Try again in a moment.');
  }
  if (error.extra.retryAfter) res.set('Retry-After', String(error.extra.retryAfter));
  res.status(error.status).json({ error: { code: error.code, message: error.message, ...error.extra } });
}
