import { supabaseAdmin } from '../config/supabase.js';
import { fail, ok } from '../utils/responses.js';
import { validateCreateBook, validateUpdateBook } from '../utils/validators.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SORTS = {
  newest: { column: 'created_at', ascending: false },
  price_asc: { column: 'price', ascending: true },
  price_desc: { column: 'price', ascending: false },
};

function validBookId(id, res) {
  if (UUID_PATTERN.test(id)) return true;
  fail(res, 'Book id must be a valid UUID.', 400);
  return false;
}

function parseNonNegativePrice(value, field, res) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.trim() === '') {
    fail(res, `${field} must be a number greater than or equal to 0.`, 400);
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 99_999_999.99) {
    return fail(res, `${field} must be a number between 0 and 99999999.99.`, 400);
  }
  return parsed;
}

function parsePositiveInteger(value, fallback, field, max, res) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    fail(res, `${field} must be a positive whole number.`, 400);
    return null;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    fail(res, `${field} must be between 1 and ${max}.`, 400);
    return null;
  }
  return parsed;
}

export async function listBooks(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  const minPrice = parseNonNegativePrice(req.query.minPrice, 'minPrice', res);
  if (res.headersSent) return;
  const maxPrice = parseNonNegativePrice(req.query.maxPrice, 'maxPrice', res);
  if (res.headersSent) return;
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return fail(res, 'minPrice cannot be greater than maxPrice.', 400);
  }

  const page = parsePositiveInteger(req.query.page, 1, 'page', 1_000_000, res);
  if (page === null) return;
  const limit = parsePositiveInteger(req.query.limit, 12, 'limit', 50, res);
  if (limit === null) return;
  const sort = req.query.sort || 'newest';
  if (!SORTS[sort]) return fail(res, 'sort must be newest, price_asc, or price_desc.', 400);
  if (req.query.category !== undefined && (typeof req.query.category !== 'string' || !req.query.category.trim() || req.query.category.trim().length > 120)) {
    return fail(res, 'category must be a non-empty string of at most 120 characters.', 400);
  }

  // Strip PostgREST logic delimiters and wildcard tokens before constructing .or().
  const search = typeof req.query.q === 'string'
    ? req.query.q.replace(/[(),%_*"\\]/g, ' ').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)
    : '';
  let query = supabaseAdmin.from('books').select('*', { count: 'exact' }).eq('is_active', true);
  if (search) query = query.or(`title.ilike.%${search}%,author.ilike.%${search}%,isbn.ilike.%${search}%`);
  if (req.query.category) query = query.ilike('category', req.query.category.trim());
  if (minPrice !== undefined) query = query.gte('price', minPrice);
  if (maxPrice !== undefined) query = query.lte('price', maxPrice);

  const start = (page - 1) * limit;
  try {
    const { data, error, count } = await query
      .order(SORTS[sort].column, { ascending: SORTS[sort].ascending })
      .order('id', { ascending: true })
      .range(start, start + limit - 1);
    if (error) return next(error);
    return ok(res, {
      books: data,
      pagination: { page, limit, total: count ?? 0, totalPages: Math.ceil((count ?? 0) / limit) },
    }, 'Books retrieved successfully.');
  } catch (error) { return next(error); }
}

export async function listManagedBooks(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  const page = parsePositiveInteger(req.query.page, 1, 'page', 1_000_000, res);
  if (page === null) return;
  const limit = parsePositiveInteger(req.query.limit, 25, 'limit', 50, res);
  if (limit === null) return;
  try {
    let query = supabaseAdmin.from('books').select('*', { count: 'exact' });
    if (req.user.role !== 'owner') query = query.eq('seller_id', req.user.id);
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);
    if (error) return next(error);
    return ok(res, {
      books: data,
      pagination: { page, limit, total: count ?? 0, totalPages: Math.ceil((count ?? 0) / limit) },
    }, 'Managed books retrieved successfully.');
  } catch (error) { return next(error); }
}

export async function getBook(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  if (!validBookId(req.params.id, res)) return;
  try {
    const { data: book, error } = await supabaseAdmin.from('books')
      .select('*, seller:profiles!books_seller_id_fkey(store_name)')
      .eq('id', req.params.id)
      .maybeSingle();
    if (error) return next(error);
    const canViewInactive = req.user?.role === 'owner'
      || (req.user?.role === 'seller' && req.user.id === book?.seller_id);
    if (!book || (!book.is_active && !canViewInactive)) return fail(res, 'Book not found.', 404);
    return ok(res, book, 'Book retrieved successfully.');
  } catch (error) { return next(error); }
}

export async function createBook(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  const validation = validateCreateBook(req.body);
  if (validation.error) return fail(res, validation.error, 400);
  try {
    const { data, error } = await supabaseAdmin.from('books')
      .insert({ ...validation.data, seller_id: req.user.id })
      .select('*')
      .single();
    if (error?.code === 'PGRST204' || error?.code === '42703') {
      console.error('Book listing schema is out of date:', { code: error.code });
      return fail(res, 'Book database schema needs an update. Run the latest supabase/schema.sql in the Supabase SQL Editor, then retry.', 503);
    }
    if (error?.code === '42501') return fail(res, 'Your seller account is not allowed to create this listing. Check the seller role and Supabase RLS policies.', 403);
    if (error) return next(error);
    return ok(res, data, 'Book listing created successfully.', 201);
  } catch (error) { return next(error); }
}

async function getBookForWrite(req, res, next) {
  const { data: book, error } = await supabaseAdmin.from('books')
    .select('id, seller_id, is_active').eq('id', req.params.id).maybeSingle();
  if (error) { next(error); return null; }
  if (!book) { fail(res, 'Book not found.', 404); return null; }
  if (req.user.role !== 'owner' && book.seller_id !== req.user.id) {
    fail(res, 'Access denied: you can only manage your own book listings.', 403);
    return null;
  }
  return book;
}

export async function updateBook(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  if (!validBookId(req.params.id, res)) return;
  const validation = validateUpdateBook(req.body);
  if (validation.error) return fail(res, validation.error, 400);
  try {
    const existing = await getBookForWrite(req, res, next);
    if (!existing) return;
    const { data, error } = await supabaseAdmin.from('books')
      .update(validation.data).eq('id', req.params.id).select('*').single();
    if (error) return next(error);
    return ok(res, data, 'Book listing updated successfully.');
  } catch (error) { return next(error); }
}

export async function deleteBook(req, res, next) {
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  if (!validBookId(req.params.id, res)) return;
  try {
    const existing = await getBookForWrite(req, res, next);
    if (!existing) return;
    const { data, error } = await supabaseAdmin.from('books')
      .update({ is_active: false }).eq('id', req.params.id).select('*').single();
    if (error) return next(error);
    return ok(res, data, 'Book listing deactivated successfully.');
  } catch (error) { return next(error); }
}
