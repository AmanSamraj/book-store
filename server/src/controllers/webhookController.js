import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { fail } from '../utils/responses.js';
import { fulfillCapturedPayment } from '../services/orderFulfillmentService.js';

function signatureIsValid(rawBody, signature, secret) {
  if (!Buffer.isBuffer(rawBody) || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expectedHex = createHmac('sha256', secret).update(rawBody).digest('hex');
  const expected = Buffer.from(expectedHex, 'hex');
  const received = Buffer.from(signature, 'hex');
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function handleRazorpayWebhook(req, res) {
  if (!env.razorpayWebhookSecret) return fail(res, 'Razorpay webhook secret is not configured.', 503);
  const signature = req.get('x-razorpay-signature');
  if (!signatureIsValid(req.body, signature, env.razorpayWebhookSecret)) {
    return fail(res, 'Missing or invalid Razorpay webhook signature.', 400);
  }

  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch {
    return fail(res, 'Webhook body is not valid JSON.', 400);
  }

  // A failed payment is acknowledged but leaves the database order pending so the
  // customer can retry. Captured/paid events are confirmed atomically in PostgreSQL.
  if (event.event === 'payment.failed') {
    return res.status(200).json({ success: true, received: true, processed: false, message: 'Payment failure acknowledged; order remains pending for retry.' });
  }
  if (!['payment.captured', 'order.paid'].includes(event.event)) {
    return res.status(200).json({ success: true, received: true, processed: false, message: 'Event acknowledged.' });
  }

  const payment = event.payload?.payment?.entity;
  const razorpayOrderId = payment?.order_id || event.payload?.order?.entity?.id;
  const paymentId = payment?.id;
  if (!razorpayOrderId || !paymentId || !Number.isInteger(payment.amount) || !payment.currency) {
    console.error('Verified Razorpay payment event is missing required payment fields.');
    return res.status(200).json({ success: true, received: true, processed: false, message: 'Verified event acknowledged; payment fields were incomplete.' });
  }
  if (payment.currency !== 'INR' || payment.status !== 'captured') {
    console.error('Verified Razorpay payment event failed currency or capture-state checks.');
    return res.status(200).json({ success: true, received: true, processed: false, message: 'Verified event acknowledged; payment state did not qualify.' });
  }
  try {
    const data = await fulfillCapturedPayment({
      razorpayOrderId,
      paymentId,
      amountPaise: payment.amount,
      currency: payment.currency,
    });
    if (data?.error) console.error('Verified Razorpay payment event was rejected by order checks:', data);
    return res.status(200).json({ success: true, received: true, ...data });
  } catch (error) {
    console.error('Verified Razorpay payment event processing failed:', error);
    return res.status(200).json({ success: true, received: true, processed: false, message: 'Verified event acknowledged; processing failed.' });
  }
}
