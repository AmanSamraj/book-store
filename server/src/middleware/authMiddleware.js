import { supabaseAdmin } from '../config/supabase.js';

const ROLES = new Set(['customer', 'seller', 'owner']);

export async function requireAuth(req, res, next) {
  if (!supabaseAdmin) {
    return res.status(503).json({ success: false, message: 'Authentication service is not configured.' });
  }

  const authorization = req.get('authorization')?.trim();
  if (!authorization) {
    return res.status(401).json({ success: false, message: 'Authorization header is required. Sign in and send a Bearer token.' });
  }
  const match = authorization.match(/^Bearer ([^\s]+)$/i);
  if (!match) {
    return res.status(401).json({ success: false, message: 'Authorization header must use: Bearer <access_token>.' });
  }

  try {
    // Supabase validates the token signature and expiry. Ignore all client-supplied roles.
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(match[1]);
    if (authError || !user) {
      return res.status(401).json({ success: false, message: 'Access token is invalid or expired. Please sign in again.' });
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, role, full_name')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) return next(profileError);
    if (!profile || !ROLES.has(profile.role)) {
      return res.status(403).json({ success: false, message: 'Account profile is unavailable. Contact support.' });
    }

    req.user = {
      id: user.id,
      email: user.email ?? null,
      role: profile.role,
      full_name: profile.full_name ?? null,
    };
    req.accessToken = match[1];
    return next();
  } catch (error) {
    return next(error);
  }
}

// Allows public handlers to personalize access when a valid token is supplied.
export async function optionalAuth(req, res, next) {
  const authorization = req.get('authorization')?.trim();
  if (!authorization) return next();
  if (!supabaseAdmin) return res.status(503).json({ success: false, message: 'Authentication service is not configured.' });
  const match = authorization.match(/^Bearer ([^\s]+)$/i);
  if (!match) return res.status(401).json({ success: false, message: 'Authorization header must use: Bearer <access_token>.' });

  try {
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(match[1]);
    if (authError || !user) return res.status(401).json({ success: false, message: 'Access token is invalid or expired. Please sign in again.' });
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles').select('id, role, full_name').eq('id', user.id).maybeSingle();
    if (profileError) return next(profileError);
    if (!profile || !ROLES.has(profile.role)) {
      return res.status(403).json({ success: false, message: 'Account profile is unavailable. Contact support.' });
    }
    req.user = { id: user.id, email: user.email ?? null, role: profile.role, full_name: profile.full_name ?? null };
    req.accessToken = match[1];
    return next();
  } catch (error) { return next(error); }
}

export function authorizeRoles(...allowedRoles) {
  if (allowedRoles.some((role) => !ROLES.has(role))) {
    throw new TypeError(`authorizeRoles received an invalid role. Allowed values: ${[...ROLES].join(', ')}.`);
  }
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required.' });
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Access denied: insufficient permissions.' });
    }
    return next();
  };
}

export const isCustomer = authorizeRoles('customer');
export const isSeller = authorizeRoles('seller');
export const isOwner = authorizeRoles('owner');
export const isSellerOrOwner = authorizeRoles('seller', 'owner');
