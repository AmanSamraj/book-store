# Production deployment guide

After deployment configuration is complete, follow [`GO_LIVE.md`](GO_LIVE.md) for the live Razorpay cutover, monitoring setup, backups, and incident response.

## 1. Prepare the domains and environment

This project supports local development and the current Vercel deployments. The frontend URL is `https://book-storefrontenf.vercel.app`; the backend origin is `https://book-storebackend-git-main-aman-samrajs-projects.vercel.app`. The backend API base is the backend origin plus `/api`; its health routes are `/health` and `/api/health`.

Keep the local frontend API base as `http://localhost:4000/api` in `client/.env`. In Vercel, set the Production `VITE_API_URL` to `https://book-storebackend-git-main-aman-samrajs-projects.vercel.app/api`. `client/.env.production.example` has that value ready to copy. Set backend `CLIENT_URL` to both exact frontend origins, comma-separated: `http://localhost:5173,https://book-storefrontenf.vercel.app`. CORS remains restricted to those origins.

Before launch, replace `example.com` in `client/index.html`, `client/public/robots.txt`, and `client/public/sitemap.xml`. Configure production Supabase and Razorpay credentials in the hosting providers’ secret managers. Never commit `.env` files or put server credentials in `VITE_*` variables.

## 2. Deploy the frontend to Vercel

1. Import the repository into Vercel and set **Root Directory** to `client`.
2. Use the Vite defaults: install `npm install`, build `npm run build`, output directory `dist`.
3. Add these production environment variables for the Production environment:

   | Variable | Value |
   |---|---|
   | `VITE_API_URL` | `https://book-storebackend-git-main-aman-samrajs-projects.vercel.app/api` |
   | `VITE_SUPABASE_URL` | Supabase production Project URL |
   | `VITE_SUPABASE_ANON_KEY` | Supabase publishable/anon key |

4. Add the production domain in Vercel and redeploy after setting variables. `client/vercel.json` rewrites browser routes to `index.html`, so direct visits to `/books/<id>`, `/checkout`, and `/orders/<id>` load the SPA.
5. Confirm `https://books.example.com/robots.txt`, `/sitemap.xml`, and `/og-cover.svg` return successfully.

For Netlify, use `client` as the base directory, `npm run build` as the build command, and `dist` as the publish directory. Add a `client/public/_redirects` file with `/* /index.html 200` instead of the Vercel config.

## 3. Deploy the API to Render or Railway

### Render

1. Create a **Web Service** from the repository and set **Root Directory** to `server`.
2. Set build command to `npm install` and start command to `npm start` (the server package has a production `start` script; no separate compile step is needed).
3. Set the health check path to `/health`.
4. Add these environment variables:

   | Variable | Value |
   |---|---|
   | `PORT` | Provided by Render; the server reads it. |
   | `NODE_ENV` | `production` |
   | `CLIENT_URL` | `http://localhost:5173,https://book-storefrontenf.vercel.app` (comma-separated allowed origins) |
   | `SUPABASE_URL` | Supabase production Project URL |
   | `SUPABASE_ANON_KEY` | Public anon/publishable key used by the server auth proxy |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase secret/service role key |
   | `RAZORPAY_KEY_ID` | Production key ID (`rzp_live_…`) |
   | `RAZORPAY_KEY_SECRET` | Server-only production Razorpay secret |
   | `RAZORPAY_WEBHOOK_SECRET` | Secret configured for the production webhook |

   Also set `TRUST_PROXY=1` when the service is behind one trusted reverse proxy. Set optional `SHIPPING_FEE`, `RESEND_API_KEY`, and `EMAIL_FROM` if those features are configured.

5. After deployment, verify `https://api.example.com/health` and `https://api.example.com/api/health` return status `ok` with a timestamp. Update the Razorpay webhook URL to `https://api.example.com/api/webhooks/razorpay` and subscribe to the payment events used by the app.

### Railway

Create a service from the repository, set the service root directory to `server`, and use `npm start`. Add the same environment variables above. Railway may provide `PORT` automatically; make sure the service receives that variable. Configure the public domain and verify `/health`.

## 4. Configure Supabase for the live domain

In Supabase Dashboard, open **Authentication → URL Configuration**:

1. Set **Site URL** to `https://book-storefrontenf.vercel.app`.
2. Add `https://book-storefrontenf.vercel.app/**` and `http://localhost:5173/**` to **Redirect URLs**. Signup confirmation redirects to the requesting allowed frontend's home page.
3. Keep both redirect entries so deployed and local sign-up flows continue working.
4. Confirm the production project URL and anon key are set in Vercel and the API host, and the service role key is set only in the API host.
5. Apply the current `supabase/schema.sql` in the production project before enabling seller cover uploads; it creates the public `book-covers` bucket with a 2 MB cap and seller-folder write policies.

## 5. Production smoke checks

- Browse, search, open a book, refresh a nested route, and confirm Vercel serves the SPA.
- Register/sign in and confirm successful login and registration return to the storefront home page. Confirm an email-confirmation link returns to the home page on the same frontend origin.
- Check seller uploads accept JPEG/PNG/WebP up to 2 MB and reject unsupported or oversized files.
- Test Razorpay using test credentials first. Switch to live keys only after a successful webhook and duplicate-event check.
- Confirm the frontend uses HTTPS API and Supabase URLs, and browser devtools contain no server secrets.
- Submit the sitemap URL in your search console after replacing the example domain.
