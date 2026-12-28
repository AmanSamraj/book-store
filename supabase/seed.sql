-- Replace the seller UUID below with an existing profiles.id whose role is seller.
-- Run after schema.sql. The seeded books are sample data only.
insert into public.books (seller_id, title, author, isbn, category, description, price, mrp, stock, language, binding, cover_urls)
values
  ('00000000-0000-0000-0000-000000000001', 'The Quiet Hours', 'Mira Sen', '9780000000001', 'Fiction', 'A gentle story for long afternoons.', 499.00, 599.00, 12, 'English', 'paperback', '{}'),
  ('00000000-0000-0000-0000-000000000001', 'Small Worlds', 'Arun Mehta', '9780000000002', 'Literary Fiction', 'Lives meet in unexpected ways.', 575.00, 650.00, 8, 'English', 'hardcover', '{}'),
  ('00000000-0000-0000-0000-000000000001', 'A Wild Garden', 'Leela Thomas', '9780000000003', 'Nature', 'Notes on finding wonder close to home.', 420.00, 500.00, 15, 'English', 'paperback', '{}'),
  ('00000000-0000-0000-0000-000000000001', 'The Long Way Home', 'Dev Rao', '9780000000004', 'Travel', 'A journey measured in small discoveries.', 525.00, 625.00, 6, 'English', 'paperback', '{}');
