import { env } from '../config/env.js';
import { supabaseAuth } from '../config/supabase.js';
import { fail, ok } from '../utils/responses.js';

function validateCredentials(body, { registering = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Request body must be an object.';
  if (typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) return 'Enter a valid email address.';
  if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) return 'Password must be between 8 and 128 characters.';
  if (registering) {
    if (typeof body.full_name !== 'string' || !body.full_name.trim() || body.full_name.trim().length > 200) return 'Full name is required and must be at most 200 characters.';
    if (!['customer', 'seller'].includes(body.role || 'customer')) return 'Choose customer or seller for registration.';
  }
  return null;
}

function authFailure(error, fallback) {
  const message = String(error?.message || '').toLowerCase();
  if (message.includes('invalid login credentials')) return failMessage('Email or password is incorrect.', 401);
  if (message.includes('email not confirmed')) return failMessage('Please confirm your email before signing in.', 403);
  if (message.includes('already registered') || message.includes('already been registered')) return failMessage('An account with this email may already exist. Try signing in.', 409);
  return failMessage(fallback, Number(error?.status) >= 400 && Number(error?.status) < 500 ? Number(error.status) : 400);
}

function failMessage(message, status) { return { message, status }; }

function safeSession(data) {
  return {
    session: data?.session || null,
    user: data?.user ? { id: data.user.id, email: data.user.email || null } : null,
  };
}

export async function register(req, res) {
  if (!supabaseAuth) return fail(res, 'Supabase Auth is not configured on the server.', 503);
  const invalid = validateCredentials(req.body, { registering: true });
  if (invalid) return fail(res, invalid, 400);
  const requestOrigin = req.get('origin');
  const redirectOrigin = requestOrigin && env.clientUrls.includes(requestOrigin) ? requestOrigin : env.clientUrl;
  try {
    const { data, error } = await supabaseAuth.auth.signUp({
      email: req.body.email.trim().toLowerCase(),
      password: req.body.password,
      options: {
        emailRedirectTo: `${redirectOrigin}/`,
        data: { full_name: req.body.full_name.trim(), requested_role: req.body.role || 'customer' },
      },
    });
    if (error) {
      const failure = authFailure(error, 'We could not create this account. Please check the details and try again.');
      return fail(res, failure.message, failure.status);
    }
    return ok(res, safeSession(data), data.session ? 'Account created successfully.' : 'Check your email to confirm your account.', 201);
  } catch (error) {
    console.error('Supabase sign-up request failed:', error.name || 'service error');
    return fail(res, 'Account service is temporarily unavailable.', 503);
  }
}

export async function login(req, res) {
  if (!supabaseAuth) return fail(res, 'Supabase Auth is not configured on the server.', 503);
  const invalid = validateCredentials(req.body);
  if (invalid) return fail(res, invalid, 400);
  try {
    const { data, error } = await supabaseAuth.auth.signInWithPassword({
      email: req.body.email.trim().toLowerCase(),
      password: req.body.password,
    });
    if (error) {
      const failure = authFailure(error, 'We could not sign you in. Please try again.');
      return fail(res, failure.message, failure.status);
    }
    return ok(res, safeSession(data), 'Signed in successfully.');
  } catch (error) {
    console.error('Supabase sign-in request failed:', error.name || 'service error');
    return fail(res, 'Account service is temporarily unavailable.', 503);
  }
}

export async function logout(req, res) {
  if (!env.supabaseAnonKey) return fail(res, 'Supabase Auth is not configured on the server.', 503);
  try {
    const response = await fetch(`${env.supabaseUrl}/auth/v1/logout`, {
      method: 'POST',
      headers: { apikey: env.supabaseAnonKey, Authorization: `Bearer ${req.accessToken}` },
    });
    if (!response.ok) {
      console.error('Supabase sign-out request failed with HTTP status:', response.status);
      return fail(res, 'Account service could not complete sign out. Please try again.', 502);
    }
    return ok(res, null, 'Signed out successfully.');
  } catch (error) {
    console.error('Supabase sign-out request failed:', error.name || 'network error');
    return fail(res, 'Account service is temporarily unavailable.', 503);
  }
}
