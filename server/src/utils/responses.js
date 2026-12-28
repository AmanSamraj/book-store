export function ok(res, data, message = 'Success', status = 200) {
  return res.status(status).json({ success: true, message, data });
}

export function fail(res, message, status = 400, details) {
  return res.status(status).json({ success: false, message, ...(details ? { details } : {}) });
}

export function notImplemented(action) {
  return (_req, res) => fail(res, `${action} is not implemented yet`, 501);
}
