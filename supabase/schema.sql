-- Chapter & Leaf bookstore schema for Supabase/PostgreSQL.
-- Safe to re-run against the Step 2 starter schema. Apply in Supabase SQL Editor.

create extension if not exists pgcrypto;

-- Profiles -------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  phone text,
  role text not null default 'customer' check (role in ('customer', 'seller', 'owner')),
  store_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists store_name text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- Books ----------------------------------------------------------------------
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete restrict,
  title text not null check (length(trim(title)) > 0),
  author text not null check (length(trim(author)) > 0),
  isbn text,nullable
  category text,
  description text,
  price numeric(10, 2) not null check (price >= 0),
  mrp numeric(10, 2) check (mrp is null or mrp >= 0),
  stock integer not null default 0 check (stock >= 0),
  cover_url text,
  cover_urls text[] not null default '{}',
  language text,
  binding text check (binding is null or binding in ('paperback', 'hardcover')),
  weight_grams integer check (weight_grams is null or weight_grams >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.books add column if not exists cover_urls text[] not null default '{}';

-- Orders ---------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete restrict,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded')),
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  shipping_fee numeric(10, 2) not null default 0 check (shipping_fee >= 0),
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  currency text not null default 'INR' check (length(currency) = 3),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  shipping_address jsonb not null check (
    jsonb_typeof(shipping_address) = 'object'
    and shipping_address ?& array['name', 'phone', 'line1', 'city', 'state', 'pincode']
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total_amount = subtotal + shipping_fee)
);

-- Order items retain title/price at purchase time even if the catalog changes.
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete restrict,
  seller_id uuid not null references public.profiles (id) on delete restrict,
  title_snapshot text not null,
  price_snapshot numeric(10, 2) not null check (price_snapshot >= 0),
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexes --------------------------------------------------------------------
create index if not exists books_category_idx on public.books (category);
create index if not exists books_seller_id_idx on public.books (seller_id);
create index if not exists books_isbn_idx on public.books (isbn);
create index if not exists orders_customer_id_idx on public.orders (customer_id);
create index if not exists orders_razorpay_order_id_idx on public.orders (razorpay_order_id);
create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists order_items_book_id_idx on public.order_items (book_id);
create index if not exists order_items_seller_id_idx on public.order_items (seller_id);
create index if not exists books_active_created_at_idx on public.books (created_at desc) where is_active;

-- updated_at triggers --------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists books_set_updated_at on public.books;
create trigger books_set_updated_at before update on public.books for each row execute function public.set_updated_at();
drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at before update on public.orders for each row execute function public.set_updated_at();
drop trigger if exists order_items_set_updated_at on public.order_items;
create trigger order_items_set_updated_at before update on public.order_items for each row execute function public.set_updated_at();

-- Signup trigger: client metadata may request seller, but can never create owner.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  requested_role text := new.raw_user_meta_data ->> 'requested_role';
begin
  insert into public.profiles (id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.email,
    case when requested_role = 'seller' then 'seller' else 'customer' end);
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Role lookup runs as function owner to avoid recursive profiles RLS checks.
create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;
revoke all on function public.current_app_role() from public;
grant execute on function public.current_app_role() to authenticated;

-- RLS and grants -------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.books enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
grant select on public.profiles, public.books, public.orders, public.order_items to anon, authenticated;
grant all on public.profiles, public.books, public.orders, public.order_items to service_role;
-- Profile updates are limited to ordinary profile fields; role is never client writable.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, email, phone, store_name) on public.profiles to authenticated;
revoke insert, update, delete on public.orders, public.order_items from anon, authenticated;
grant insert, update, delete on public.books to authenticated;
-- No direct client writes to orders/order_items. Trusted server code creates and updates these.

drop policy if exists "Users read own profile" on public.profiles;
drop policy if exists "Owners read all profiles" on public.profiles;
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Owners read all profiles" on public.profiles for select to authenticated using ((select public.current_app_role()) = 'owner');
create policy "Users update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "Anyone reads active books" on public.books;
drop policy if exists "Sellers read own books" on public.books;
drop policy if exists "Owners manage all books" on public.books;
drop policy if exists "Owners read all books" on public.books;
drop policy if exists "Owners update all books" on public.books;
drop policy if exists "Owners delete all books" on public.books;
drop policy if exists "Sellers insert own books" on public.books;
drop policy if exists "Sellers update own books" on public.books;
drop policy if exists "Sellers delete own books" on public.books;
create policy "Anyone reads active books" on public.books for select to anon, authenticated using (is_active);
create policy "Sellers read own books" on public.books for select to authenticated
  using (seller_id = (select auth.uid()) and (select public.current_app_role()) = 'seller');
create policy "Owners read all books" on public.books for select to authenticated
  using ((select public.current_app_role()) = 'owner');
create policy "Owners update all books" on public.books for update to authenticated
  using ((select public.current_app_role()) = 'owner') with check ((select public.current_app_role()) = 'owner');
create policy "Owners delete all books" on public.books for delete to authenticated
  using ((select public.current_app_role()) = 'owner');
create policy "Sellers insert own books" on public.books for insert to authenticated
  with check (seller_id = (select auth.uid()) and (select public.current_app_role()) = 'seller');
create policy "Sellers update own books" on public.books for update to authenticated
  using (seller_id = (select auth.uid()) and (select public.current_app_role()) = 'seller')
  with check (seller_id = (select auth.uid()) and (select public.current_app_role()) = 'seller');
create policy "Sellers delete own books" on public.books for delete to authenticated
  using (seller_id = (select auth.uid()) and (select public.current_app_role()) = 'seller');

drop policy if exists "Customers read own orders" on public.orders;
drop policy if exists "Owners read all orders" on public.orders;
create policy "Customers read own orders" on public.orders for select to authenticated
  using (customer_id = (select auth.uid()) and (select public.current_app_role()) = 'customer');
create policy "Owners read all orders" on public.orders for select to authenticated
  using ((select public.current_app_role()) = 'owner');

drop policy if exists "Customers read own order items" on public.order_items;
drop policy if exists "Sellers read items for own books" on public.order_items;
drop policy if exists "Owners read all order items" on public.order_items;
create policy "Customers read own order items" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid()))
    and (select public.current_app_role()) = 'customer');
create policy "Sellers read items for own books" on public.order_items for select to authenticated
  using (seller_id = (select auth.uid()) and (select public.current_app_role()) = 'seller');
create policy "Owners read all order items" on public.order_items for select to authenticated
  using ((select public.current_app_role()) = 'owner');

-- Public cover reads; only sellers can write cover objects in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-covers', 'book-covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public reads book covers" on storage.objects;
create policy "Public reads book covers" on storage.objects for select to anon, authenticated
  using (bucket_id = 'book-covers');

drop policy if exists "Sellers upload own book covers" on storage.objects;
create policy "Sellers upload own book covers" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'book-covers'
    and (select public.current_app_role()) = 'seller'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Sellers update own book covers" on storage.objects;
create policy "Sellers update own book covers" on storage.objects for update to authenticated
  using (
    bucket_id = 'book-covers'
    and (select public.current_app_role()) = 'seller'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'book-covers'
    and (select public.current_app_role()) = 'seller'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Sellers delete own book covers" on storage.objects;
create policy "Sellers delete own book covers" on storage.objects for delete to authenticated
  using (
    bucket_id = 'book-covers'
    and (select public.current_app_role()) = 'seller'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Optional sample data: replace this UUID with an existing seller profile ID.
-- The insert is commented so this migration succeeds in a fresh project.
-- insert into public.books (seller_id, title, author, isbn, category, description, price, mrp, stock, language, binding) values
-- ('00000000-0000-0000-0000-000000000001', 'The Quiet Hours', 'Mira Sen', '9780000000001', 'Fiction', 'A gentle story for long afternoons.', 499.00, 599.00, 12, 'English', 'paperback'),
-- ('00000000-0000-0000-0000-000000000001', 'Small Worlds', 'Arun Mehta', '9780000000002', 'Literary Fiction', 'Lives meet in unexpected ways.', 575.00, 650.00, 8, 'English', 'hardcover'),
-- ('00000000-0000-0000-0000-000000000001', 'A Wild Garden', 'Leela Thomas', '9780000000003', 'Nature', 'Notes on finding wonder close to home.', 420.00, 500.00, 15, 'English', 'paperback'),
-- ('00000000-0000-0000-0000-000000000001', 'The Long Way Home', 'Dev Rao', '9780000000004', 'Travel', 'A journey measured in small discoveries.', 525.00, 625.00, 6, 'English', 'paperback');
