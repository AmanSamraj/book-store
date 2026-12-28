import { supabase } from '../lib/supabaseClient.js';

const COVER_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const MAX_COVER_BYTES = 2 * 1024 * 1024;

export async function uploadBookCover(file, userId) {
  if (!file) throw new Error('Choose a cover image to upload.');
  const extension = COVER_TYPES.get(file.type);
  if (!extension) throw new Error('Cover images must be JPEG, PNG, or WebP.');
  if (file.size > MAX_COVER_BYTES) throw new Error('Cover images must be 2 MB or smaller.');
  if (!userId) throw new Error('Sign in as a seller before uploading a cover.');
  if (!supabase) throw new Error('Image storage is not configured.');

  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { data, error } = await supabase.storage.from('book-covers').upload(path, file, {
    cacheControl: '31536000',
    contentType: file.type,
    upsert: false,
  });
  if (error) throw new Error(error.message || 'The cover image could not be uploaded.');
  return supabase.storage.from('book-covers').getPublicUrl(data.path).data.publicUrl;
}
