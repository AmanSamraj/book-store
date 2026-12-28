-- Pending-order creation. Run after supabase/schema.sql.
-- Inventory is checked here, then checked and deducted atomically at payment capture.
create or replace function public.create_pending_order(
  p_customer_id uuid,
  p_items jsonb,
  p_shipping_address jsonb,
  p_shipping_fee numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
  v_book record;
  v_order public.orders%rowtype;
  v_subtotal numeric(18, 2) := 0;
  v_shipping_fee numeric(10, 2);
  v_items jsonb := '[]'::jsonb;
begin
  if p_customer_id is null or p_items is null or jsonb_typeof(p_items) <> 'array' then
    return jsonb_build_object('error', 'INVALID_CART', 'message', 'Cart must contain at least one item.');
  end if;
  if jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('error', 'INVALID_CART', 'message', 'Cart must contain at least one item.');
  end if;
  if p_shipping_fee is null or p_shipping_fee < 0 then
    return jsonb_build_object('error', 'INVALID_SHIPPING_FEE', 'message', 'Shipping fee is invalid.');
  end if;
  v_shipping_fee := round(p_shipping_fee, 2);

  -- Lock in UUID order to reduce deadlocks when carts overlap.
  for v_item in
    select x.book_id, sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(book_id uuid, quantity integer)
    group by x.book_id
    order by x.book_id
  loop
    if v_item.book_id is null or v_item.quantity is null or v_item.quantity < 1 then
      return jsonb_build_object('error', 'INVALID_CART', 'message', 'Each cart item needs a book_id and positive quantity.');
    end if;
    select b.id, b.title, b.price, b.seller_id, b.stock, b.is_active
      into v_book
      from public.books b
      where b.id = v_item.book_id
      for update;
    if not found or not v_book.is_active then
      return jsonb_build_object('error', 'BOOK_UNAVAILABLE', 'book_id', v_item.book_id, 'message', 'A requested book is unavailable.');
    end if;
    if v_book.stock < v_item.quantity then
      return jsonb_build_object(
        'error', 'OUT_OF_STOCK', 'book_id', v_item.book_id, 'title', v_book.title,
        'available', v_book.stock, 'requested', v_item.quantity,
        'message', 'A requested book does not have enough stock.'
      );
    end if;
    v_subtotal := v_subtotal + (v_book.price * v_item.quantity);
    if v_subtotal > 99999999.99 then
      return jsonb_build_object('error', 'ORDER_TOTAL_TOO_HIGH', 'message', 'Order subtotal exceeds the supported amount.');
    end if;
  end loop;

  if v_subtotal + v_shipping_fee > 99999999.99 then
    return jsonb_build_object('error', 'ORDER_TOTAL_TOO_HIGH', 'message', 'Order total exceeds the supported amount.');
  end if;

  insert into public.orders (
    customer_id, status, subtotal, shipping_fee, total_amount, currency, shipping_address
  ) values (
    p_customer_id, 'pending_payment', v_subtotal, v_shipping_fee, v_subtotal + v_shipping_fee, 'INR', p_shipping_address
  ) returning * into v_order;

  for v_item in
    select x.book_id, sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(book_id uuid, quantity integer)
    group by x.book_id
    order by x.book_id
  loop
    select title, price, seller_id into v_book from public.books where id = v_item.book_id;
    insert into public.order_items (order_id, book_id, seller_id, title_snapshot, price_snapshot, quantity)
      values (v_order.id, v_item.book_id, v_book.seller_id, v_book.title, v_book.price, v_item.quantity);
  end loop;

  select coalesce(jsonb_agg(to_jsonb(oi) order by oi.created_at, oi.id), '[]'::jsonb)
    into v_items from public.order_items oi where oi.order_id = v_order.id;

  return jsonb_build_object('order', to_jsonb(v_order), 'order_items', v_items);
end;
$$;

revoke all on function public.create_pending_order(uuid, jsonb, jsonb, numeric) from public, anon, authenticated;
grant execute on function public.create_pending_order(uuid, jsonb, jsonb, numeric) to service_role;

-- Atomically deduct inventory and pay a bookstore order. A same-payment retry is
-- treated as already processed; a different payment cannot pay the order twice.
create or replace function public.confirm_order_payment(
  p_order_id uuid,
  p_razorpay_payment_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_book record;
  v_item_count integer := 0;
begin
  if p_order_id is null or coalesce(p_razorpay_payment_id, '') = '' then
    return jsonb_build_object('error', 'INVALID_PAYMENT', 'message', 'Order id and payment id are required.');
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('error', 'ORDER_NOT_FOUND', 'message', 'Order was not found.');
  end if;
  if v_order.status in ('paid', 'shipped', 'delivered') then
    if v_order.razorpay_payment_id = p_razorpay_payment_id then
      return jsonb_build_object('processed', true, 'idempotent', true, 'order_id', v_order.id, 'status', v_order.status);
    end if;
    return jsonb_build_object('error', 'PAYMENT_CONFLICT', 'message', 'Order was already confirmed by a different payment.');
  end if;
  if v_order.status <> 'pending_payment' then
    return jsonb_build_object('error', 'INVALID_ORDER_STATE', 'message', 'Order is not awaiting payment.');
  end if;

  select count(*) into v_item_count from public.order_items where order_id = p_order_id;
  if v_item_count = 0 then
    return jsonb_build_object('error', 'EMPTY_ORDER', 'message', 'Order has no items to fulfill.');
  end if;

  -- Lock all referenced inventory rows in a stable order and validate everything
  -- before making the first decrement, so concurrent captures cannot oversell.
  for v_item in
    select oi.book_id, sum(oi.quantity)::integer as quantity
    from public.order_items oi
    where oi.order_id = p_order_id
    group by oi.book_id
    order by oi.book_id
  loop
    select b.id, b.stock, b.title into v_book
      from public.books b where b.id = v_item.book_id for update;
    if not found then
      return jsonb_build_object('error', 'BOOK_MISSING', 'book_id', v_item.book_id, 'message', 'An order item no longer has a catalog record.');
    end if;
    if v_book.stock < v_item.quantity then
      return jsonb_build_object(
        'error', 'OUT_OF_STOCK', 'book_id', v_item.book_id, 'title', v_book.title,
        'available', v_book.stock, 'requested', v_item.quantity,
        'message', 'Inventory changed before payment confirmation.'
      );
    end if;
  end loop;

  for v_item in
    select oi.book_id, sum(oi.quantity)::integer as quantity
    from public.order_items oi
    where oi.order_id = p_order_id
    group by oi.book_id
    order by oi.book_id
  loop
    update public.books set stock = stock - v_item.quantity where id = v_item.book_id;
  end loop;

  update public.orders
    set status = 'paid', razorpay_payment_id = p_razorpay_payment_id
    where id = p_order_id;
  return jsonb_build_object('processed', true, 'idempotent', false, 'order_id', p_order_id, 'status', 'paid');
end;
$$;

revoke all on function public.confirm_order_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.confirm_order_payment(uuid, text) to service_role;

-- Mark payment paid only after a verified Razorpay event. Locking makes duplicate
-- payment.captured/order.paid deliveries idempotent even when sent concurrently.
create or replace function public.confirm_razorpay_payment(
  p_razorpay_order_id text,
  p_payment_id text,
  p_amount_paise bigint,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_expected_paise bigint;
  v_result jsonb;
begin
  if coalesce(p_razorpay_order_id, '') = '' or coalesce(p_payment_id, '') = '' then
    return jsonb_build_object('error', 'INVALID_PAYMENT', 'message', 'Razorpay order/payment id is missing.');
  end if;
  select * into v_order from public.orders
    where razorpay_order_id = p_razorpay_order_id
    for update;
  if not found then
    return jsonb_build_object('error', 'ORDER_NOT_FOUND', 'message', 'No bookstore order matches this Razorpay order.');
  end if;

  v_expected_paise := round(v_order.total_amount * 100)::bigint;
  if p_currency is distinct from v_order.currency or p_amount_paise is distinct from v_expected_paise then
    return jsonb_build_object('error', 'AMOUNT_OR_CURRENCY_MISMATCH', 'message', 'Captured payment does not match the stored order total.');
  end if;
  v_result := public.confirm_order_payment(v_order.id, p_payment_id);
  return v_result;
end;
$$;

revoke all on function public.confirm_razorpay_payment(text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.confirm_razorpay_payment(text, text, bigint, text) to service_role;

-- Aggregate owner dashboard data without transferring the complete catalog/orders.
create or replace function public.get_owner_dashboard_stats()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'books', (select count(*) from public.books),
    'active_books', (select count(*) from public.books where is_active),
    'customers', (select count(*) from public.profiles where role = 'customer'),
    'sellers', (select count(*) from public.profiles where role = 'seller'),
    'orders', (select count(*) from public.orders),
    'pending_orders', (select count(*) from public.orders where status = 'pending_payment'),
    'paid_orders', (select count(*) from public.orders where status in ('paid', 'shipped', 'delivered')),
    'paid_revenue', (select coalesce(round(sum(total_amount), 2), 0) from public.orders where status in ('paid', 'shipped', 'delivered')),
    'low_stock_books', (select count(*) from public.books where is_active and stock <= 3)
  );
$$;
revoke all on function public.get_owner_dashboard_stats() from public, anon, authenticated;
grant execute on function public.get_owner_dashboard_stats() to service_role;
