# Bookstore end-to-end QA checklist

## Automated backend integration tests

Run from `server/`:

```sh
npm install
npm test
```

The Vitest/Supertest suite exercises public book listing, customer write denial, cross-customer order denial, order input price tampering, invalid webhook signatures, and duplicate captured events reaching the idempotent payment RPC. Supabase and Razorpay boundaries are mocked so these tests do not need credentials.

The duplicate webhook test checks that the API delegates both deliveries to `confirm_razorpay_payment` and returns the RPC’s idempotent result. It does not prove PostgreSQL locks or stock updates. Verify those against a disposable Supabase project by applying `supabase/schema.sql` and `supabase/order_procedures.sql`, then use the database-backed steps below.

## Manual customer, seller, and owner journey

| # | Role / step | Action | Pass condition |
|---:|---|---|---|
| 1 | Customer registration | Register with email/password and choose customer. Confirm email if enabled, then sign in. | Profile exists with `customer` role; owner cannot be selected in the client UI. |
| 2 | Browse and search | Browse `/books`; search title, author, and ISBN; choose category, price range, sort, and another page. | Results and pagination match filters; only active listings appear publicly. |
| 3 | Book detail | Open a book, inspect seller/store and price, then test an unknown or inactive book URL. | Active book details render; unavailable books show the not-found state. |
| 4 | Cart drawer | Add multiple books, change quantities, remove one, refresh, and open the cart drawer. | Count and totals stay consistent; empty cart state is clear. |
| 5 | Checkout and Razorpay Test Mode | Submit a valid address, create order, then complete a Razorpay test payment. Also test cancel/failure and insufficient stock. | Server-created amount matches current database prices; success navigates to verifying state; failure leaves order unpaid; insufficient stock returns 409. |
| 6 | Invoice view | After the verified webhook marks the order paid, open order details and invoice. | Invoice has snapshots, shipping address, totals, and payment reference; another customer receives 403. |
| 7 | Seller book and fulfillment | Sign in as seller, add a listing, update stock/details, inspect seller order items, advance paid → shipped → delivered. | Seller can manage only their own listings and relevant order items; invalid transitions are rejected. |
| 8 | Owner platform view | Sign in as owner and inspect platform dashboard/order list; verify customer and seller controls. | Owner sees platform-wide records and can manage any listing; role is sourced from the profile. |

## Webhook and atomic inventory verification

1. Use a disposable database and create a book with a known stock count; create an order for a known quantity.
2. Complete a Razorpay Test Mode payment and confirm the webhook endpoint receives `payment.captured` or `order.paid` with a valid signature.
3. Confirm the order becomes `paid`, payment ID is stored, and stock decreases exactly once.
4. Trigger the same verified event again. Confirm it returns HTTP 200, keeps the same payment ID, and stock does not decrease again.
5. Send a bad signature and confirm HTTP 400 with no order or stock change.
6. Race two distinct orders for the last available unit in a disposable test database. At most one should confirm; stock must never become negative. Review any captured payment rejected for stock as an operational refund case.

## Responsive and UX pass

| Viewport | Check |
|---|---|
| 375px mobile | No horizontal page overflow; navbar/search/cart remain usable; book cards form two columns; checkout form stacks; buttons and inputs have comfortable touch targets. |
| 768px tablet | Navigation, filters, grid, cart, and checkout remain readable; checkout columns stack or fit without clipping. |
| 1280px+ desktop | Header and content use balanced max-widths; book grid shows 3–4 columns; checkout summary sits beside the form; footer columns align cleanly. |

At every viewport, also check loading, empty, validation, API error, and payment-verifying states; keyboard tab order; visible focus; and readable contrast.
