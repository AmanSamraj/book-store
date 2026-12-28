import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

// Never expose this service role client or its key to the browser.
export const supabaseAdmin = env.supabaseUrl && env.supabaseServiceRoleKey
  ? createClient(env.supabaseUrl, env.supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

// Public-key client for password sign-up/sign-in routes. Never use this client for privileged DB writes.
export const supabaseAuth = env.supabaseUrl && env.supabaseAnonKey
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  : null;

export function requireSupabaseAdmin() {
  if (!supabaseAdmin) throw new Error('Supabase server credentials are not configured');
  return supabaseAdmin;
}
