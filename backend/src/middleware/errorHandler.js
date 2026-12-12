/**
 * Global error handler middleware.
 * Client-facing messages stay generic for 5xx; full detail is logged here.
 */
const errorHandler = (err, req, res, next) => {
  console.error('Error:', err);

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(e => e.message);
    return res.status(400).json({
      success: false,
      message: 'Validation Error',
      details: errors,
    });
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const keyValue = err.keyValue || {};
    const message = Object.hasOwn(keyValue, 'key')
      ? 'Local profile already exists'
      : 'A job with this ID and source already exists';
    return res.status(400).json({
      success: false,
      message,
      details: message,
    });
  }

  // Mongoose cast error (invalid ID)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid ID format',
    });
  }

  const statusCode = err.statusCode || 500;
  const message =
    statusCode < 500 ? err.message || 'Request failed' : 'Internal server error';

  return res.status(statusCode).json({
    success: false,
    message,
  });
};

export default errorHandler;
