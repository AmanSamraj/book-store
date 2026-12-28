import { env } from '../config/env.js';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function formatInr(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value);
}

function confirmationHtml(invoice) {
  const rows = invoice.items.map((item) => `
    <tr>
      <td style="padding:12px 0;border-bottom:1px solid #eee8dc">${escapeHtml(item.title)} × ${item.quantity}</td>
      <td style="padding:12px 0;border-bottom:1px solid #eee8dc;text-align:right">${formatInr(item.line_total)}</td>
    </tr>`).join('');
  const address = invoice.shipping_address || {};
  const addressText = [address.name, address.line1, address.city, address.state, address.pincode, address.phone]
    .filter(Boolean).map(escapeHtml).join('<br>');
  return `<!doctype html><html><body style="margin:0;background:#f7f4ed;color:#252821;font-family:Arial,sans-serif">
    <main style="max-width:620px;margin:32px auto;padding:32px;background:#fffefa;border:1px solid #e8e4da;border-radius:16px">
      <p style="color:#788064;font-size:12px;letter-spacing:2px;text-transform:uppercase">Chapter &amp; Leaf</p>
      <h1 style="font-family:Georgia,serif;font-size:30px;font-weight:normal">Your next chapter is on its way.</h1>
      <p>Thanks for your order, ${escapeHtml(invoice.customer.name)}. We’ve confirmed your payment.</p>
      <p><strong>Invoice ${escapeHtml(invoice.invoice_number)}</strong><br>Payment reference: ${escapeHtml(invoice.payment_reference_id)}</p>
      <table style="width:100%;border-collapse:collapse">${rows}</table>
      <p style="line-height:1.8">Subtotal: ${formatInr(invoice.subtotal)}<br>Shipping: ${formatInr(invoice.shipping_fee)}<br><strong>Total paid: ${formatInr(invoice.total_amount)}</strong></p>
      <h2 style="font-family:Georgia,serif;font-weight:normal">Delivery address</h2><p style="line-height:1.6">${addressText}</p>
      <p style="color:#77796f;font-size:13px">We’ll send another note when your books are on their way.</p>
    </main></body></html>`;
}

export async function sendOrderConfirmationEmail({ to, invoice }) {
  if (!to) {
    console.info(`Order confirmation email skipped for ${invoice.order_id}: customer email is unavailable.`);
    return { sent: false, reason: 'missing_recipient' };
  }
  if (!env.resendApiKey || !env.emailFrom) {
    console.info(`Order confirmation email skipped for ${invoice.order_id}: Resend is not configured.`);
    return { sent: false, reason: 'not_configured' };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [to],
        subject: `Order confirmed · ${invoice.invoice_number}`,
        html: confirmationHtml(invoice),
      }),
    });
    if (!response.ok) {
      console.error(`Order confirmation email failed for ${invoice.order_id}: Resend returned HTTP ${response.status}.`);
      return { sent: false, reason: 'provider_rejected' };
    }
    return { sent: true };
  } catch (error) {
    console.error(`Order confirmation email failed for ${invoice.order_id}: ${error.name || 'network error'}.`);
    return { sent: false, reason: 'provider_unavailable' };
  }
}
