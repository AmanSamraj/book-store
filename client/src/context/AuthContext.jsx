import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { apiFetch } from '../services/api.js';

const AuthContext = createContext(null);

export function authErrorMessage(error) {
  const message = (error?.message || '').toLowerCase();
  if (message.includes('invalid login credentials')) return 'Email or password is incorrect.';
  if (message.includes('email not confirmed')) return 'Please confirm your email using the link we sent you.';
  if (message.includes('expired') || message.includes('refresh token')) return 'Your session has expired. Please sign in again.';
  if (message.includes('already registered') || message.includes('already been registered')) return 'An account with this email already exists.';
  if (message.includes('password')) return 'Choose a password with at least 8 characters.';
  if (message.includes('fetch') || message.includes('network')) return 'Could not reach the account service. Check your connection and try again.';
  return error?.message || 'Something went wrong. Please try again.';
}

async function getProfile(user) {
  if (!user || !supabase) return null;
  const { data, error } = await supabase.from('profiles').select('id, role, full_name, phone, email').eq('id', user.id).maybeSingle();
  if (error) throw error;
  return data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback(async (session) => {
    setSession(session ?? null);
    const nextUser = session?.user ?? null;
    setUser(nextUser);
    if (!nextUser) { setProfile(null); return; }
    try { setProfile(await getProfile(nextUser)); }
    catch (error) { console.error('Could not load account profile:', error); setProfile(null); }
  }, []);

  useEffect(() => {
    if (!supabase) { setLoading(false); return undefined; }
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      // Defer Supabase queries beyond the auth callback to avoid auth-lock deadlocks.
      Promise.resolve().then(() => active && applySession(session)).finally(() => active && setLoading(false));
    });
    supabase.auth.getSession().then(({ data: { session } }) => active ? applySession(session) : undefined)
      .catch((error) => { console.error('Could not restore account session:', error); if (active) { setSession(null); setUser(null); setProfile(null); } })
      .finally(() => active && setLoading(false));
    return () => { active = false; subscription.unsubscribe(); };
  }, [applySession]);

  const signUp = useCallback(async ({ email, password, fullName, role = 'customer' }) => {
    if (!supabase) throw new Error('Account service is not configured. Set the Supabase client environment variables.');
    if (!['customer', 'seller'].includes(role)) throw new Error('Choose customer or seller for account registration.');
    const result = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, full_name: fullName, role }),
    });
    const data = result.data;
    // A database trigger should create profiles.id = auth.users.id and validate requested_role.
    if (data.session) {
      const { error } = await supabase.auth.setSession(data.session);
      if (error) throw new Error(authErrorMessage(error));
      await applySession(data.session);
    }
    return { ...data, message: result.message };
  }, [applySession]);

  const signIn = useCallback(async ({ email, password }) => {
    if (!supabase) throw new Error('Account service is not configured. Set the Supabase client environment variables.');
    const result = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    const data = result.data;
    if (!data?.session) throw new Error('Account service did not return a sign-in session.');
    const { error } = await supabase.auth.setSession(data.session);
    if (error) throw new Error(authErrorMessage(error));
    await applySession(data.session);
    return data;
  }, [applySession]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    let remoteError;
    if (session?.access_token) {
      try {
        await apiFetch('/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
      } catch (error) { remoteError = error; }
    }
    const { error: localError } = await supabase.auth.signOut({ scope: 'local' });
    setSession(null); setUser(null); setProfile(null);
    if (remoteError) throw new Error(authErrorMessage(remoteError));
    if (localError) throw new Error(authErrorMessage(localError));
  }, [session?.access_token]);

  const value = useMemo(() => ({ user, session, profile, loading, signUp, signIn, signOut }), [user, session, profile, loading, signUp, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
