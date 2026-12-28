import { Router } from 'express';
import { authorizeRoles, requireAuth } from '../middleware/authMiddleware.js';
import { notImplemented } from '../utils/responses.js';

const router = Router();

router.post('/register', notImplemented('Register account'));
router.post('/login', notImplemented('Sign in'));
router.post('/logout', notImplemented('Sign out'));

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
