import { supabaseAdmin } from '../config/supabase.js';

const amount = (value) => Number(Number(value || 0).toFixed(2));

export function buildInvoice(order) {
  const date = new Date(order.created_at);
  const datePart = Number.isNaN(date.getTime()) ? 'DATE' : date.toISOString().slice(0, 10).replaceAll('-', '');
  const items = (order.order_items || []).map((item) => {
    const unitPrice = amount(item.price_snapshot);
    return {
      book_id: item.book_id,
      title: item.title_snapshot,
      quantity: item.quantity,
      unit_price: unitPrice,
      line_total: amount(unitPrice * item.quantity),
    };
  });
  return {
    invoice_number: `CL-${datePart}-${String(order.id).slice(0, 8).toUpperCase()}`,
    order_id: order.id,
    order_date: order.created_at,
    customer: {
      name: order.customer?.full_name || order.shipping_address?.name || 'Reader',
      email: order.customer?.email || null,
    },
    shipping_address: order.shipping_address,
    items,
    subtotal: amount(order.subtotal),
    shipping_fee: amount(order.shipping_fee),
    total_amount: amount(order.total_amount),
    currency: order.currency || 'INR',
    payment_reference_id: order.razorpay_payment_id,
  };
}

export async function getInvoiceRecord(orderId) {
  if (!supabaseAdmin) throw new Error('Database service is not configured.');
  const { data: order, error } = await supabaseAdmin.from('orders')
    .select('id, customer_id, status, created_at, subtotal, shipping_fee, total_amount, currency, razorpay_payment_id, shipping_address, customer:profiles!orders_customer_id_fkey(full_name, email), order_items(id, book_id, title_snapshot, price_snapshot, quantity)')
    .eq('id', orderId).maybeSingle();
  if (error) throw error;
  if (!order) return null;
  return { customerId: order.customer_id, status: order.status, customerEmail: order.customer?.email || null, invoice: buildInvoice(order) };
}
