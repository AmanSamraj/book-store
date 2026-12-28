import { Router } from 'express';
import {
  createOrder, createPaymentOrder, getAllOrders, getMyOrders, getOrderById, getOrderInvoice, getSellerOrders, updateOrderStatus,
} from '../controllers/orderController.js';
import { isOwner, isSellerOrOwner, requireAuth } from '../middleware/authMiddleware.js';
import { notImplemented } from '../utils/responses.js';

const router = Router();

router.post('/', requireAuth, createOrder);
router.post('/:id/create-payment', requireAuth, createPaymentOrder);
router.get('/my-orders', requireAuth, getMyOrders);
router.get('/seller-orders', requireAuth, isSellerOrOwner, getSellerOrders);
router.get('/', requireAuth, isOwner, getAllOrders);
router.patch('/:id/status', requireAuth, isSellerOrOwner, updateOrderStatus);
router.post('/:id/verify-payment', requireAuth, notImplemented('Verify payment'));
router.get('/:id/invoice', requireAuth, getOrderInvoice);
router.get('/:id', requireAuth, getOrderById);

export default router;
