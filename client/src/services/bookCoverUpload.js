import { supabase } from '../lib/supabaseClient.js';

const COVER_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const MAX_COVER_BYTES = 2 * 1024 * 1024;

function friendlyStorageError(error) {
  const message = String(error?.message || '').toLowerCase();
  if (message.includes('bucket') && (message.includes('not found') || message.includes('does not exist'))) {
    return 'The book-covers storage bucket is missing. Run supabase/schema.sql in the Supabase SQL Editor.';
  }
  if (message.includes('row-level security') || message.includes('not authorized') || message.includes('unauthorized')) {
    return 'Supabase rejected this upload. Confirm this account has the seller role and run supabase/schema.sql to install seller storage policies.';
  }
  if (message.includes('jwt') || message.includes('token')) {
    return 'The Supabase login session is not accepted for uploads. Sign out and sign back in, and check that the frontend and backend use the same Supabase project.';
  }
  if (message.includes('size') || message.includes('large') || message.includes('payload')) {
    return 'Each book image must be 2 MB or smaller.';
  }
  if (message.includes('fetch') || message.includes('network')) {
    return 'Could not reach Supabase Storage. Check the deployed Supabase URL and network connection.';
  }
  return error?.message || 'The book image could not be uploaded.';
}

export async function uploadBookCover(file, userId) {
  if (!file) throw new Error('Choose a cover image to upload.');
  const extension = COVER_TYPES.get(file.type);
  if (!extension) throw new Error('Cover images must be JPEG, PNG, or WebP.');
  if (file.size > MAX_COVER_BYTES) throw new Error('Cover images must be 2 MB or smaller.');
  if (!userId) throw new Error('Sign in as a seller before uploading a cover.');
  if (!supabase) throw new Error('Image storage is not configured. In Vercel set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then redeploy the frontend.');

  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(friendlyStorageError(sessionError));
  if (!session?.access_token || session.user?.id !== userId) {
    throw new Error('Your seller session is missing or expired. Sign out and sign back in before uploading photos.');
  }

  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { data, error } = await supabase.storage.from('book-covers').upload(path, file, {
    cacheControl: '31536000',
    contentType: file.type,
    upsert: false,
  });
  if (error) throw new Error(friendlyStorageError(error));
  return supabase.storage.from('book-covers').getPublicUrl(data.path).data.publicUrl;
}
