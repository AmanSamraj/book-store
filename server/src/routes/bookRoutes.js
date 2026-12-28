import { Router } from 'express';
import { createBook, deleteBook, getBook, listBooks, listManagedBooks, updateBook } from '../controllers/bookController.js';
import { isSeller, isSellerOrOwner, optionalAuth, requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.get('/', listBooks);
router.get('/manage', requireAuth, isSellerOrOwner, listManagedBooks);
router.get('/:id', optionalAuth, getBook);
router.post('/', requireAuth, isSeller, createBook);
router.patch('/:id', requireAuth, isSellerOrOwner, updateBook);
router.delete('/:id', requireAuth, isSellerOrOwner, deleteBook);

export default router;
