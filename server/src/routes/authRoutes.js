import { Router } from 'express';
import { authorizeRoles, requireAuth } from '../middleware/authMiddleware.js';
import { login, logout, register } from '../controllers/authController.js';
import { authRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, login);
router.post('/logout', requireAuth, logout);

router.get('/me', requireAuth, (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

router.get('/seller-check', requireAuth, authorizeRoles('seller', 'owner'), (req, res) => {
  res.json({ success: true, message: 'Seller access confirmed.', data: { user: req.user } });
});

router.get('/owner-check', requireAuth, authorizeRoles('owner'), (req, res) => {
  res.json({ success: true, message: 'Owner access confirmed.', data: { user: req.user } });
});

export default router;
