// Localhost mutation guard replacing cookie-auth CSRF tokens.
// The server binds to 127.0.0.1 and carries no ambient credentials, so a
// browser page on another origin must not drive state changes. Requests
// without an Origin header (curl, local tools) are allowed; browser
// mutations are allowed only from the configured frontend origins.
export const allowedOrigins = (process.env.CORS_ORIGIN ||
  'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function originGuard(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) {
    return next();
  }

  const origin = req.get('origin');
  if (!origin || allowedOrigins.includes(origin)) {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: 'Origin not allowed',
  });
}

export default originGuard;
