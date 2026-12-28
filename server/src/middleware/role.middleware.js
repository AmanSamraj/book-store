// Compatibility exports for route modules using the earlier role middleware name.
export { authorizeRoles, isCustomer, isOwner, isSeller, isSellerOrOwner, authorizeRoles as requireRole } from './authMiddleware.js';
