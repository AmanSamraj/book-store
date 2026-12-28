-- Apply in Supabase SQL Editor before deploying the multi-photo listing UI.
-- Safe to run more than once.
alter table public.books
  add column if not exists cover_urls text[] not null default '{}';

-- Keep existing single-cover listings visible in the new gallery.
update public.books
set cover_urls = array[cover_url]
where cover_url is not null
  and btrim(cover_url) <> ''
  and cardinality(cover_urls) = 0;
