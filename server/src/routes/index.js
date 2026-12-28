import { Router } from 'express';
import authRoutes from './authRoutes.js';
import booksRoutes from './bookRoutes.js';
import ordersRoutes from './orderRoutes.js';
import webhookRoutes from './webhooks.routes.js';
import dashboardRoutes from './dashboardRoutes.js';
import { env } from '../config/env.js';
import { ok } from '../utils/responses.js';

const router = Router();
router.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));
router.get('/checkout-config', (_req, res) => ok(res, { shipping_fee: env.shippingFee, currency: 'INR' }, 'Checkout settings retrieved.'));
router.use('/auth', authRoutes);
router.use('/books', booksRoutes);
router.use('/orders', ordersRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/webhooks', webhookRoutes);
export default router;
