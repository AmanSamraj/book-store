import { Router } from 'express';
import { getOwnerDashboard } from '../controllers/dashboardController.js';
import { isOwner, requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.get('/owner', requireAuth, isOwner, getOwnerDashboard);
export default router;
