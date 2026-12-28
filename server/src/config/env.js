import 'dotenv/config';

const required = ['PORT', 'CLIENT_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
const missing = required.filter((key) => !process.env[key]?.trim());
if (missing.length) {
  throw new Error(`Missing required environment variable${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Copy server/.env.example to server/.env and fill in these values.`);
}

const port = Number(process.env.PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a whole number between 1 and 65535.');
}

function validatedUrl(name, value) {
  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
    return parsed;
  } catch {
    throw new Error(`${name} must be a valid http:// or https:// URL.`);
  }
}

const clientUrl = validatedUrl('CLIENT_URL', process.env.CLIENT_URL).origin;
const supabaseUrl = validatedUrl('SUPABASE_URL', process.env.SUPABASE_URL).origin;
const shippingFee = Number(process.env.SHIPPING_FEE || '0');
if (!Number.isFinite(shippingFee) || shippingFee < 0 || shippingFee > 99_999_999.99) {
  throw new Error('SHIPPING_FEE must be a non-negative amount no greater than 99999999.99.');
}
const trustProxy = Number(process.env.TRUST_PROXY || '0');
if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 10) {
  throw new Error('TRUST_PROXY must be an integer from 0 to 10 (number of trusted proxy hops).');
}

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  trustProxy,
  port,
  clientUrl,
  supabaseUrl,
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  shippingFee: Math.round(shippingFee * 100) / 100,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  resendApiKey: process.env.RESEND_API_KEY || '',
  emailFrom: process.env.EMAIL_FROM || '',
});
