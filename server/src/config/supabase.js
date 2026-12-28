import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

// Never expose this service role client or its key to the browser.
export const supabaseAdmin = env.supabaseUrl && env.supabaseServiceRoleKey
  ? createClient(env.supabaseUrl, env.supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

export function requireSupabaseAdmin() {
  if (!supabaseAdmin) throw new Error('Supabase server credentials are not configured');
  return supabaseAdmin;
}
