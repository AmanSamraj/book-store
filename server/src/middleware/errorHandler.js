export function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

import { env } from '../config/env.js';

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  const rawStatus = Number(error.status || error.statusCode || 500);
  const status = rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;
  if (status >= 500) console.error(error);

  const development = env.nodeEnv === 'development';
  const message = status >= 500 && !development
    ? 'Internal server error'
    : (error.message || 'Request failed');

  res.status(status).json({
    success: false,
    message,
    ...(development ? { stack: error.stack } : {}),
  });
}
