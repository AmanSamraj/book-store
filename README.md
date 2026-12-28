# Chapter & Leaf — Full-stack bookstore starter

A React + Vite storefront and Express API workspace with Supabase Auth, PostgreSQL catalog/order APIs, Razorpay checkout/webhooks, and role-based dashboards.

## Requirements

- Node.js 20.19+ or 22.12+ (Vite 6 requirement)
- npm

## Install

From the repository root:

```bash
npm install --prefix client
npm install --prefix server
```

Copy `client/.env.example` to `client/.env` and `server/.env.example` to `server/.env`. The server requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` at startup. Set `SUPABASE_ANON_KEY` to enable the backend signup/sign-in/sign-out proxy; Razorpay values are required when starting payment checkout.

## Run locally

Open two terminals at the repository root:

```bash
npm run dev:client
```

```bash
npm run dev:server
```

The Vite app runs at `http://localhost:5173`; the Express API runs at `http://localhost:4000` with a health response at `http://localhost:4000/api/health`.

## Workspace tree

```text
book-store/
├── .gitignore
├── package.json
├── README.md
├── client/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── components/ (Navbar, Footer, Button, Input, BookCard, Loader)
│       ├── context/ (AuthContext, CartContext)
│       ├── lib/ (Supabase browser client)
│       ├── pages/ (Home, Books, BookDetail, Cart, Checkout, Login, Register, dashboards)
│       ├── routes/ (router and protected role route)
│       └── services/ (fetch API client)
└── server/
    ├── .env.example
    ├── package.json
    └── src/
        ├── app.js
        ├── index.js
        ├── config/ (environment, Supabase admin client)
        ├── controllers/ (auth, books, orders, webhooks)
        ├── middleware/ (auth, role, error handling)
        ├── routes/ (auth, books, orders, webhooks)
        ├── services/ (auth, books, orders)
        └── utils/ (validators, response helpers)
```

Root scripts are `npm run dev:client`, `npm run dev:server`, and `npm run build` (client production build).

## Start the API server

Install its runtime middleware from the repository root with `npm install --prefix server express cors helmet morgan dotenv` (these dependencies are also recorded in `server/package.json`). Copy `server/.env.example` to `server/.env` and set all required values before launch. Then run `npm run dev:server`; verify with:

```bash
curl http://localhost:4000/api/health
```

The health response includes `status: "ok"` and an ISO timestamp. Browser CORS is restricted to the comma-separated origins in `CLIENT_URL` (local Vite and the deployed storefront); Razorpay webhook requests receive the untouched raw body buffer as `req.body` for HMAC verification. Successful login and registration return to the storefront home page.

For local development, use `VITE_API_URL=http://localhost:4000/api` from `client/.env.example`. For the deployed Vercel frontend, copy the production value from `client/.env.production.example` into Vercel Project Settings → Environment Variables, then redeploy the frontend. The backend API URL includes `/api`; the service health URLs are `/health` and `/api/health`.

## Deployment security notes

The API applies Helmet defaults, exact-origin credentialed CORS, a 300-request/15-minute API limit, and a shared 10-request/15-minute limiter on order creation and payment-order creation. Razorpay webhooks are skipped by the general IP limiter and remain protected by raw-body HMAC validation plus the 1 MB body limit. Set `TRUST_PROXY` to the exact number of trusted reverse-proxy hops in your host (commonly `1`); do not set it to `true` without understanding your proxy chain. The default rate-limit store is in-memory, so use a shared store such as Redis when running multiple server instances. Central errors return generic JSON; full stack traces are logged only on the server.

Public books and owner/customer/seller order lists cap `limit` at 50. The server validates UUID path parameters and whitelists book and shipping fields. The server-only Supabase and Razorpay secrets must only exist in `server/.env` or the deployment secret manager.

## Protected auth routes

The browser sends registration and sign-in through `POST /api/auth/register` and `POST /api/auth/login`; sign-out calls `POST /api/auth/logout`. Configure `SUPABASE_ANON_KEY` in the server environment for these proxy routes. Supabase Auth still issues the access/refresh session, and protected API routes receive its access token as a Bearer token. Role checks always use the verified user's row in `public.profiles`.

```bash
curl http://localhost:4000/api/auth/me \
  -H "Authorization: Bearer <supabase_access_token>"

curl http://localhost:4000/api/auth/seller-check \
  -H "Authorization: Bearer <supabase_access_token>"

curl http://localhost:4000/api/auth/owner-check \
  -H "Authorization: Bearer <supabase_access_token>"
```

`GET /api/auth/me` returns **200** with `{ "success": true, "data": { "user": { "id": "…", "email": "…", "role": "customer|seller|owner", "full_name": "…" } } }` for an authenticated account. Missing/malformed/expired tokens return **401**, for example `{ "success": false, "message": "Authorization header is required. Sign in and send a Bearer token." }`. A valid customer calling `/seller-check`, or a valid seller calling `/owner-check`, gets **403** with `{ "success": false, "message": "Access denied: insufficient permissions." }`.

## Book API examples

Public listing supports `q`, `category`, `minPrice`, `maxPrice`, `sort` (`newest`, `price_asc`, `price_desc`), `page`, and `limit`:

```bash
curl "http://localhost:4000/api/books?q=quiet&category=Fiction&minPrice=100&sort=price_asc&page=1&limit=12"
```

Create a listing using a seller access token (only sellers may create listings; the API always assigns the authenticated seller as `seller_id`):

```bash
curl -X POST http://localhost:4000/api/books \
  -H "Authorization: Bearer <seller_access_token>" \
  -H "Content-Type: application/json" \
  -d '{"title":"The Quiet Hours","author":"Mira Sen","category":"Fiction","price":499,"stock":12,"isbn":"9780000000001"}'
```

A customer token is rejected with **403** on either write route:

```bash
curl -X POST http://localhost:4000/api/books \
  -H "Authorization: Bearer <customer_access_token>" \
  -H "Content-Type: application/json" \
  -d '{"title":"A Book","author":"An Author","category":"Fiction","price":100,"stock":1}'

curl -X PATCH http://localhost:4000/api/books/<book_uuid> \
  -H "Authorization: Bearer <customer_access_token>" \
  -H "Content-Type: application/json" \
  -d '{"stock":4}'
```

Sellers can update or deactivate only their listings; owners can manage any listing. Delete is a soft delete that sets `is_active` to false.
`GET /api/books/manage` returns seller-owned listings (or all listings for the owner). `GET /api/dashboard/owner` returns aggregate platform statistics and is owner-only; run `supabase/order_procedures.sql` to install the service-role-only stats RPC.

## Order API and inventory

Run [`supabase/order_procedures.sql`](supabase/order_procedures.sql) after the main schema. It installs the service-role-only order and dashboard RPCs. `create_pending_order` locks catalog rows, verifies active status and current stock, snapshots database prices/titles/sellers, and creates the order and items in one transaction. It does not reserve stock; inventory is deducted atomically after payment capture, so simultaneous pending orders for the last copy require payment/stock reconciliation. Set optional `SHIPPING_FEE` in `server/.env` (defaults to `0.00`); the client cannot provide a fee or book price.

`POST /api/orders` accepts `{ "items": [{ "book_id": "<uuid>", "quantity": 1 }], "shipping_address": { "name": "…", "phone": "…", "line1": "…", "city": "…", "state": "…", "pincode": "…" } }`. It returns **409** for inactive or out-of-stock books. Other routes are `GET /api/orders/my-orders`, `GET /api/orders/seller-orders`, owner-only `GET /api/orders?status=paid&page=1&limit=25`, `GET /api/orders/:id`, and seller/owner `PATCH /api/orders/:id/status` with `{ "status": "shipped" }` or `{ "status": "delivered" }`. Payment confirmation remains reserved for payment verification/webhook handling; this status route only permits fulfillment transitions. Pending orders check availability without reserving stock; stock is rechecked and deducted atomically when payment is captured.

## Razorpay checkout and webhooks

Install the SDK with `npm install --prefix server razorpay` (already present in `server/package.json`). In Razorpay Dashboard **Test Mode**, create API keys and set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `server/.env`. The secret stays on the server; only the key ID is returned to the browser. Set a separate random webhook secret in the Dashboard webhook configuration and in `RAZORPAY_WEBHOOK_SECRET`.

After creating a bookstore order, call `POST /api/orders/<order_uuid>/create-payment` with the customer's Supabase Bearer token. A successful response looks like:

```json
{
  "success": true,
  "message": "Payment order is ready.",
  "data": {
    "razorpay_order_id": "order_example123",
    "amount": 49900,
    "currency": "INR",
    "key_id": "rzp_test_example"
  }
}
```

For local webhooks, expose port 4000 with `ngrok http 4000` (or a Cloudflare Tunnel) and configure the public URL plus `/api/webhooks/razorpay` in Razorpay Dashboard → **Account & Settings → Webhooks**. Subscribe to `order.paid`, `payment.captured`, and `payment.failed`; use the same webhook secret in the dashboard and server env. Use the Dashboard **Test Webhook** action to send sample events. The handler validates `X-Razorpay-Signature` against the untouched raw body. Captured/paid events confirm the stored order through the idempotent SQL RPC in `supabase/order_procedures.sql`; failed events are acknowledged and leave the order pending for retry. A test webhook with sample IDs will be acknowledged but only changes an order if its Razorpay order ID, payment amount, and currency match a real pending order.

## Post-payment fulfillment and invoices

The verified webhook calls `orderFulfillmentService`, which invokes `confirm_order_payment` through the amount-checking `confirm_razorpay_payment` wrapper. The RPC locks the order and all referenced book rows, validates all stock before any decrement, then deducts stock and marks the order paid in one transaction. A duplicate event with the same payment ID returns idempotently and does not send another confirmation email. `GET /api/orders/:id/invoice` is available to the owning customer or an owner after payment confirmation.

Confirmation email delivery is optional. Configure `RESEND_API_KEY` and `EMAIL_FROM` to send through Resend; without them the API logs a concise skip. Email delivery is started after the database commit and does not hold the webhook response open. Provider failures are logged and do not undo payment confirmation or change the webhook response. Keep logs to order IDs, provider HTTP status/error class, and processing outcome; do not log API keys, webhook signatures, raw payloads, addresses, or full provider response bodies. If stock is no longer available at capture time, the RPC will not mark the order paid; because payment may already have been captured, that event needs operator review/refund handling.

## Supabase setup

1. In the Supabase dashboard, choose **New project**, select an organization, enter a project name and database password, choose a region, and create the project.
2. Open **Project Settings → API** (or **Connect** in the current dashboard). Copy the Project URL and publishable/anon key into `client/.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; also set the anon/publishable key in `server/.env` as `SUPABASE_ANON_KEY` for the auth proxy. Copy the **service_role** key only into `server/.env` as `SUPABASE_SERVICE_ROLE_KEY`; never use it in any `VITE_*` variable or browser code.
3. In **Authentication → Providers → Email**, enable Email and password sign-in. Decide whether email confirmation is required; when enabled, users see a confirmation notice after registration.
4. In **Authentication → URL Configuration**, set Site URL to `https://book-storefrontenf.vercel.app` and add both `https://book-storefrontenf.vercel.app/**` and `http://localhost:5173/**` under Redirect URLs. Signup confirmation returns to the home page on the same allowed origin that started registration.
5. Run the SQL in [`supabase/schema.sql`](supabase/schema.sql) using **SQL Editor**. It creates the profile table and signup trigger. It permits customer/seller selection but always prevents client signup from assigning owner. Promote an owner only by a trusted manual database operation.
6. In **Storage**, create a bucket named `book-covers` and enable **Public bucket** (the SQL also creates/updates it). Public read means anyone with an image URL can view a cover. The SQL storage policies allow only authenticated sellers to upload, update, and delete objects in their own folder; customers and owners cannot write cover objects.
7. Seller accounts get a **List Your Books** link in the storefront navigation. Title, author, MRP, and at least one photo are required. Selling price defaults to MRP, stock defaults to 1, and the remaining catalog fields are optional. The form accepts up to five JPEG, PNG, or WebP photos (2 MB each); the product page shows them in a swipeable gallery. For an existing database, first run [`supabase/migrations/20261228_book_gallery.sql`](supabase/migrations/20261228_book_gallery.sql) in SQL Editor.
8. Restart the dev servers after creating local env files. `@supabase/supabase-js` is already listed in both packages; install explicitly with `npm install --prefix client @supabase/supabase-js` and `npm install --prefix server @supabase/supabase-js` if setting up from scratch.

## QA and integration tests

Run the mocked backend integration suite with `npm test --prefix server`. It covers public book query parameters, customer authorization, order price tampering, invalid webhook signatures, and duplicate webhook delegation to the idempotent payment RPC. See [`QA_CHECKLIST.md`](QA_CHECKLIST.md) for the manual customer/seller/owner journey, database-backed webhook and inventory checks, and 375px/768px/1280px responsive review.


## Database schema

Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor. It creates or upgrades profiles, books, orders, and order items; adds role-safe signup and timestamp triggers, indexes, grants, and RLS policies. Order and payment writes are intentionally reserved for trusted server code. To load example catalog rows, first create a seller account, copy its `profiles.id`, replace the placeholder UUID in [`supabase/seed.sql`](supabase/seed.sql), and run that file.

