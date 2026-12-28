export function notFound(req, res) {
  res.status(404).json({ success: false, message: 'Route not found.' });
}

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  const rawStatus = Number(error.status || error.statusCode || 500);
  const status = rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;
  if (status >= 500) console.error('Unhandled API error:', error.stack || error);
  const safeMessages = {
    400: 'Invalid request.',
    401: 'Authentication required.',
    403: 'Request not allowed.',
    404: 'Route not found.',
    413: 'Request body is too large.',
    415: 'Unsupported request content type.',
    429: 'Too many requests. Please try again later.',
  };
  const message = safeMessages[status] || (status >= 500 ? 'Internal server error.' : 'Request could not be processed.');
  return res.status(status).json({ success: false, message });
}
