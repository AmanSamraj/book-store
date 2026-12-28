import { Router } from 'express';
import {
  createOrder, createPaymentOrder, getAllOrders, getMyOrders, getOrderById, getOrderInvoice, getSellerOrders, updateOrderStatus,
} from '../controllers/orderController.js';
import { isOwner, isSellerOrOwner, requireAuth } from '../middleware/authMiddleware.js';
import { checkoutRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.post('/', checkoutRateLimiter, requireAuth, createOrder);
router.post('/:id/create-payment', checkoutRateLimiter, requireAuth, createPaymentOrder);
router.get('/my-orders', requireAuth, getMyOrders);
router.get('/seller-orders', requireAuth, isSellerOrOwner, getSellerOrders);
router.get('/', requireAuth, isOwner, getAllOrders);
router.patch('/:id/status', requireAuth, isSellerOrOwner, updateOrderStatus);
router.get('/:id/invoice', requireAuth, getOrderInvoice);
router.get('/:id', requireAuth, getOrderById);

export default router;
