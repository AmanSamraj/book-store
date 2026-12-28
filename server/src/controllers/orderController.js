import { supabaseAdmin } from '../config/supabase.js';
import { env } from '../config/env.js';
import { razorpay, razorpayKeyId } from '../config/razorpay.js';
import { fail, ok } from '../utils/responses.js';
import { createPendingOrder } from '../services/orders.service.js';
import { getInvoiceRecord } from '../services/invoiceService.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORDER_STATUSES = new Set(['pending_payment', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded']);
const TRANSITIONS = {
  pending_payment: [],
  paid: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
};

function validId(id, res) {
  if (UUID_PATTERN.test(id)) return true;
  fail(res, 'Order id must be a valid UUID.', 400);
  return false;
}

function validateShippingAddress(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'shipping_address must be an object.';
  for (const field of ['name', 'phone', 'line1', 'city', 'state', 'pincode']) {
    if (typeof value[field] !== 'string' || !value[field].trim()) return `shipping_address.${field} is required.`;
  }
  const limits = { name: 200, phone: 40, line1: 500, city: 120, state: 120, pincode: 20 };
  for (const [field, max] of Object.entries(limits)) {
    if (value[field].trim().length > max) return `shipping_address.${field} must be at most ${max} characters.`;
  }
  return null;
}

function sanitizedShippingAddress(value) {
  return Object.fromEntries(['name', 'phone', 'line1', 'city', 'state', 'pincode'].map((field) => [field, value[field].trim()]));
}

function validateItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) return 'items must contain between 1 and 50 cart entries.';
  const seen = new Set();
  for (const [index, item] of items.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || !UUID_PATTERN.test(item.book_id || '')) {
      return `items[${index}].book_id must be a valid UUID.`;
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
      return `items[${index}].quantity must be a whole number from 1 to 100.`;
    }
    if (seen.has(item.book_id)) return 'Each book_id may appear only once in items.';
    seen.add(item.book_id);
  }
  return null;
}

function validPage(value, fallback, field, max, res) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    fail(res, `${field} must be a positive whole number.`, 400);
    return null;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    fail(res, `${field} must be between 1 and ${max}.`, 400);
    return null;
  }
  return parsed;
}

export async function createOrder(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  const itemError = validateItems(req.body?.items);
  if (itemError) return fail(res, itemError, 400);
  const addressError = validateShippingAddress(req.body?.shipping_address);
  if (addressError) return fail(res, addressError, 400);

  try {
    const { data, error } = await createPendingOrder({
      customerId: req.user.id,
      items: req.body.items.map(({ book_id, quantity }) => ({ book_id, quantity })),
      shippingAddress: sanitizedShippingAddress(req.body.shipping_address),
      shippingFee: env.shippingFee,
    });
    if (error) return next(error);
    if (data?.error === 'OUT_OF_STOCK') {
      return fail(res, `${data.title || 'A requested book'} has only ${data.available} in stock; ${data.requested} requested.`, 409, {
        code: data.error, book_id: data.book_id, available: data.available, requested: data.requested,
      });
    }
    if (data?.error === 'BOOK_UNAVAILABLE') {
      return fail(res, 'A requested book is unavailable or inactive.', 409, { code: data.error, book_id: data.book_id });
    }
    if (data?.error) return fail(res, data.message || 'Could not create the order.', 400, { code: data.error });
    return ok(res, data, 'Pending order created; inventory will be deducted when payment is confirmed.', 201);
  } catch (error) { return next(error); }
}

export async function createPaymentOrder(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  if (!razorpay || !razorpayKeyId) return fail(res, 'Razorpay test/live credentials are not configured.', 503);
  if (!validId(req.params.id, res)) return;
  try {
    const { data: order, error: readError } = await supabaseAdmin.from('orders')
      .select('id, customer_id, status, total_amount, currency, razorpay_order_id')
      .eq('id', req.params.id).maybeSingle();
    if (readError) return next(readError);
    if (!order) return fail(res, 'Order not found.', 404);
    if (order.customer_id !== req.user.id) return fail(res, 'Access denied: this order belongs to another account.', 403);
    if (order.status !== 'pending_payment') return fail(res, 'Only pending orders can start payment.', 409);
    if (order.currency !== 'INR') return fail(res, 'This checkout is configured for INR orders only.', 409);

    const amount = Math.round(Number(order.total_amount) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0) return fail(res, 'Order total must be greater than zero to start payment.', 400);

    // A saved Razorpay order can be reused if the client retries this request.
    if (order.razorpay_order_id) {
      return ok(res, { razorpay_order_id: order.razorpay_order_id, amount, currency: 'INR', key_id: razorpayKeyId }, 'Payment order is ready.');
    }

    let razorpayOrder;
    try {
      razorpayOrder = await razorpay.orders.create({
        amount,
        currency: 'INR',
        receipt: order.id,
        notes: { order_id: order.id, customer_id: req.user.id },
      });
    } catch (razorpayError) {
      // Another simultaneous request may already have created and saved this receipt.
      const { data: latest } = await supabaseAdmin.from('orders')
        .select('status, razorpay_order_id').eq('id', order.id).maybeSingle();
      if (latest?.status === 'pending_payment' && latest.razorpay_order_id) {
        return ok(res, { razorpay_order_id: latest.razorpay_order_id, amount, currency: 'INR', key_id: razorpayKeyId }, 'Payment order is ready.');
      }
      console.error('Razorpay order creation failed:', {
        status: razorpayError?.statusCode || razorpayError?.status || 'unknown',
        code: razorpayError?.error?.code || razorpayError?.code || 'unclassified',
      });
      return fail(res, 'Could not start payment with Razorpay. Please try again.', 502);
    }
    if (!razorpayOrder?.id) return fail(res, 'Razorpay did not return an order id.', 502);

    const { data: saved, error: saveError } = await supabaseAdmin.from('orders')
      .update({ razorpay_order_id: razorpayOrder.id })
      .eq('id', order.id).eq('status', 'pending_payment').is('razorpay_order_id', null)
      .select('razorpay_order_id').maybeSingle();
    if (saveError) return next(saveError);
    if (saved?.razorpay_order_id) {
      return ok(res, { razorpay_order_id: saved.razorpay_order_id, amount, currency: 'INR', key_id: razorpayKeyId }, 'Payment order is ready.');
    }

    // Resolve a race with a second request without returning its unused external order.
    const { data: latest, error: latestError } = await supabaseAdmin.from('orders')
      .select('status, razorpay_order_id').eq('id', order.id).maybeSingle();
    if (latestError) return next(latestError);
    if (latest?.status === 'pending_payment' && latest.razorpay_order_id) {
      return ok(res, { razorpay_order_id: latest.razorpay_order_id, amount, currency: 'INR', key_id: razorpayKeyId }, 'Payment order is ready.');
    }
    return fail(res, 'Order is no longer pending payment. Reload checkout.', 409);
  } catch (error) { return next(error); }
}

export async function getMyOrders(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  const page = validPage(req.query.page, 1, 'page', 1_000_000, res);
  if (page === null) return;
  const limit = validPage(req.query.limit, 25, 'limit', 50, res);
  if (limit === null) return;
  try {
    const { data, error, count } = await supabaseAdmin.from('orders')
      .select('*, order_items(*)', { count: 'exact' })
      .eq('customer_id', req.user.id)
      .order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);
    if (error) return next(error);
    return ok(res, {
      orders: data,
      pagination: { page, limit, total: count ?? 0, totalPages: Math.ceil((count ?? 0) / limit) },
    }, 'Your orders retrieved successfully.');
  } catch (error) { return next(error); }
}

export async function getSellerOrders(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  const page = validPage(req.query.page, 1, 'page', 1_000_000, res);
  if (page === null) return;
  const limit = validPage(req.query.limit, 25, 'limit', 50, res);
  if (limit === null) return;
  try {
    const { data, error, count } = await supabaseAdmin.from('order_items')
      .select('id, order_id, book_id, seller_id, title_snapshot, price_snapshot, quantity, created_at, order:orders!order_items_order_id_fkey(id, status, created_at, shipping_address)', { count: 'exact' })
      .eq('seller_id', req.user.id)
      .order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);
    if (error) return next(error);
    const items = data.map((item) => {
      const { shipping_address: address, ...order } = item.order || {};
      return { ...item, order: { ...order, shipping_address: address ? { city: address.city, pincode: address.pincode } : null } };
    });
    return ok(res, { items, pagination: { page, limit, total: count ?? 0, totalPages: Math.ceil((count ?? 0) / limit) } }, 'Seller order items retrieved successfully.');
  } catch (error) { return next(error); }
}

export async function getAllOrders(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  const page = validPage(req.query.page, 1, 'page', 1_000_000, res);
  if (page === null) return;
  const limit = validPage(req.query.limit, 25, 'limit', 50, res);
  if (limit === null) return;
  if (req.query.status !== undefined && (typeof req.query.status !== 'string' || !ORDER_STATUSES.has(req.query.status))) {
    return fail(res, `status must be one of: ${[...ORDER_STATUSES].join(', ')}.`, 400);
  }
  try {
    let query = supabaseAdmin.from('orders').select('*, order_items(*)', { count: 'exact' });
    if (req.query.status) query = query.eq('status', req.query.status);
    const { data, error, count } = await query.order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);
    if (error) return next(error);
    return ok(res, {
      orders: data,
      pagination: { page, limit, total: count ?? 0, totalPages: Math.ceil((count ?? 0) / limit) },
    }, 'Platform orders retrieved successfully.');
  } catch (error) { return next(error); }
}

export async function getOrderById(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  if (!validId(req.params.id, res)) return;
  try {
    const { data: order, error } = await supabaseAdmin.from('orders')
      .select('*, order_items(*)').eq('id', req.params.id).maybeSingle();
    if (error) return next(error);
    if (!order) return fail(res, 'Order not found.', 404);

    const isCustomer = req.user.id === order.customer_id;
    const isOwner = req.user.role === 'owner';
    const sellerItems = req.user.role === 'seller'
      ? order.order_items.filter((item) => item.seller_id === req.user.id)
      : [];
    if (!isCustomer && !isOwner && sellerItems.length === 0) {
      return fail(res, 'Access denied: this order does not belong to your account.', 403);
    }
    if (req.user.role === 'seller' && !isCustomer && !isOwner) {
      const { customer_id: _customerId, shipping_address: address, order_items: _items, ...sellerSafeOrder } = order;
      return ok(res, {
        ...sellerSafeOrder,
        shipping_address: { city: address?.city, pincode: address?.pincode },
        order_items: sellerItems,
      }, 'Order retrieved successfully.');
    }
    return ok(res, order, 'Order retrieved successfully.');
  } catch (error) { return next(error); }
}

export async function getOrderInvoice(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  if (!validId(req.params.id, res)) return;
  try {
    const record = await getInvoiceRecord(req.params.id);
    if (!record) return fail(res, 'Order not found.', 404);
    if (req.user.role !== 'owner' && req.user.id !== record.customerId) {
      return fail(res, 'Access denied: only the customer or owner can view this invoice.', 403);
    }
    if (!['paid', 'shipped', 'delivered', 'refunded'].includes(record.status)) {
      return fail(res, 'An invoice is available after payment is confirmed.', 409);
    }
    return ok(res, record.invoice, 'Invoice retrieved successfully.');
  } catch (error) { return next(error); }
}

export async function updateOrderStatus(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  if (!validId(req.params.id, res)) return;
  const nextStatus = req.body?.status;
  if (typeof nextStatus !== 'string' || !ORDER_STATUSES.has(nextStatus)) {
    return fail(res, `status must be one of: ${[...ORDER_STATUSES].join(', ')}.`, 400);
  }

  try {
    const { data: order, error: readError } = await supabaseAdmin.from('orders')
      .select('id, customer_id, status, order_items(seller_id)').eq('id', req.params.id).maybeSingle();
    if (readError) return next(readError);
    if (!order) return fail(res, 'Order not found.', 404);
    if (req.user.role !== 'owner' && !order.order_items.some((item) => item.seller_id === req.user.id)) {
      return fail(res, 'Access denied: you do not manage items in this order.', 403);
    }

    const allowed = TRANSITIONS[order.status] || [];
    const sellerAllowed = ['shipped', 'delivered'].includes(nextStatus);
    if (!allowed.includes(nextStatus) || (req.user.role === 'seller' && !sellerAllowed)) {
      return fail(res, `Order cannot transition from ${order.status} to ${nextStatus}.`, 409);
    }

    // Payment confirmation/refunds must come from payment verification or webhook handling.
    const { data: updated, error: updateError } = await supabaseAdmin.from('orders')
      .update({ status: nextStatus }).eq('id', order.id).eq('status', order.status).select('*').maybeSingle();
    if (updateError) return next(updateError);
    if (!updated) return fail(res, 'Order status changed during this request. Reload and try again.', 409);
    return ok(res, updated, 'Order status updated successfully.');
  } catch (error) { return next(error); }
}
