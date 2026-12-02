export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function errorHandler(err, _req, res, _next) {
  console.error(err);
  const status = err.status || (err.code === 11000 ? 409 : 500);
  res.status(status).json({ message: err.status ? err.message : err.code === 11000 ? 'Already in use' : 'Server error' });
}

export const httpError = (status, message) => Object.assign(new Error(message), { status });
