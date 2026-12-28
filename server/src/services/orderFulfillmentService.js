import { supabaseAdmin } from '../config/supabase.js';
import { getInvoiceRecord } from './invoiceService.js';
import { sendOrderConfirmationEmail } from './emailService.js';

export async function fulfillCapturedPayment({ razorpayOrderId, paymentId, amountPaise, currency }) {
  if (!supabaseAdmin) throw new Error('Database service is not configured.');
  const { data, error } = await supabaseAdmin.rpc('confirm_razorpay_payment', {
    p_razorpay_order_id: razorpayOrderId,
    p_payment_id: paymentId,
    p_amount_paise: amountPaise,
    p_currency: currency,
  });
  if (error) throw error;
  if (data?.error || !data?.processed) return data;

  // Only the first successful transition sends an email. Duplicate webhook events
  // return idempotent=true from the database and do no repeated side effects.
  if (!data.idempotent) {
    // Do not hold Razorpay's webhook response open while an email provider responds.
    void sendConfirmationEmail(data.order_id);
  }
  return data;
}

async function sendConfirmationEmail(orderId) {
  try {
    const record = await getInvoiceRecord(orderId);
    if (record?.invoice) await sendOrderConfirmationEmail({ to: record.customerEmail, invoice: record.invoice });
  } catch (error) {
    console.error(`Post-payment invoice/email preparation failed for order ${orderId}: ${error.name || 'service error'}.`);
  }
}
