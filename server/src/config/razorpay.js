import Razorpay from 'razorpay';
import { env } from './env.js';

// Keep the secret in this server-only module. Never serialize this client to browser code.
export const razorpay = env.razorpayKeyId && env.razorpayKeySecret
  ? new Razorpay({ key_id: env.razorpayKeyId, key_secret: env.razorpayKeySecret })
  : null;

export const razorpayKeyId = env.razorpayKeyId;
