export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function errorHandler(err, _req, res, _next) {
  console.error('ERROR:', err);
  const status = err.status || (err.code === 11000 ? 409 : err.name === 'MulterError' ? 400 : 500);
  const detail = err.message || err.error?.message || 'Server error';
  res.status(status).json({
    message: err.status || process.env.NODE_ENV !== 'production' ? detail : 'Server error',
  });
}

export const httpError = (status, message) => Object.assign(new Error(message), { status });
