import { supabaseAdmin } from '../config/supabase.js';

// The SQL RPC performs inventory locking, snapshots, and all order writes atomically.
export async function createPendingOrder({ customerId, items, shippingAddress, shippingFee }) {
  if (!supabaseAdmin) throw new Error('Database service is not configured.');
  return supabaseAdmin.rpc('create_pending_order', {
    p_customer_id: customerId,
    p_items: items,
    p_shipping_address: shippingAddress,
    p_shipping_fee: shippingFee,
  });
}
