import { rateLimit } from 'express-rate-limit';

const jsonLimitMessage = (message) => ({ success: false, message });

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: (req) => /^\/api\/webhooks\/razorpay\/?$/.test(req.originalUrl.split('?')[0]),
  message: jsonLimitMessage('Too many API requests. Please wait a little and try again.'),
});

export const checkoutRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: jsonLimitMessage('Too many checkout attempts. Please wait before trying again.'),
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: jsonLimitMessage('Too many sign-in attempts. Please wait before trying again.'),
});
