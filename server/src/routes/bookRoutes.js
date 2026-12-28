import { Router } from 'express';
import { createBook, deleteBook, getBook, listBooks, updateBook } from '../controllers/bookController.js';
import { isSellerOrOwner, optionalAuth, requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.get('/', listBooks);
router.get('/:id', optionalAuth, getBook);
router.post('/', requireAuth, isSellerOrOwner, createBook);
router.patch('/:id', requireAuth, isSellerOrOwner, updateBook);
router.delete('/:id', requireAuth, isSellerOrOwner, deleteBook);

export default router;
