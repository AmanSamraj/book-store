# Go-live and post-launch runbook

Use this after the production frontend and API are deployed and the test-mode checkout has passed. Keep an operator and a second reviewer available during the first live transaction.

## Live Razorpay cutover

- [ ] Confirm Razorpay account activation/KYC is approved and the settlement bank account is correct.
- [ ] In Razorpay Dashboard, switch to **Live Mode**, generate Live API keys, and store `RAZORPAY_KEY_ID` (`rzp_live_…`) and `RAZORPAY_KEY_SECRET` in the backend host’s secret manager. Do not put the secret in Vercel or any `VITE_*` variable.
- [ ] Add a **Live Mode** webhook at `https://your-api-domain.com/api/webhooks/razorpay`. Live and Test webhooks are configured separately.
- [ ] Subscribe to `payment.captured` and `payment.failed`. Also subscribe to `order.paid` if that event is enabled for the account; the handler accepts it. Use the webhook secret generated for this live webhook as `RAZORPAY_WEBHOOK_SECRET`, distinct from the test secret.
- [ ] Check that the API host accepts HTTPS requests on port 443 and that the live webhook URL is publicly reachable.
- [ ] Update all three Razorpay variables together, then restart/redeploy the API. Make a server-only configuration check that the key ID starts with `rzp_live_`; never print either secret to logs.
- [ ] Complete one real low-value purchase (for example ₹1 if the catalog and payment minimum allow it). Tell the tester it is a real charge. Refund it afterward if the transaction is only for verification and the account’s refund process allows it.
- [ ] In Razorpay Dashboard, confirm the payment is **Captured**. In application logs and PostgreSQL, confirm the signed webhook was accepted, the order is `paid`, the payment reference matches, inventory was deducted exactly once, and the confirmation email was accepted by the provider.
- [ ] Confirm the payment appears in Razorpay settlement details when the settlement is available. Settlement timing may differ from the payment capture time.
- [ ] Re-deliver the same event using Razorpay’s webhook delivery/retry controls. Confirm HTTP 200 and no second stock deduction or duplicate email.
- [ ] Keep the prior Test Mode configuration recorded in the secret manager’s version history so operators can identify which environment a key belongs to. Never point the live site back at Test Mode to recover a live-payment incident.

Razorpay’s Dashboard supports separate Test and Live webhook configurations. A non-2xx webhook response is treated as a delivery failure and retried, so verify delivery status as well as the customer-facing checkout result. See [Razorpay webhooks](https://razorpay.com/docs/webhooks), [payment dashboard actions](https://razorpay.com/docs/payments/payments/dashboard), and [live integration steps](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps).

## Uptime and error monitoring

- [ ] Create an HTTP(S) monitor for `https://your-api-domain.com/health`, expected HTTP 200, with email alerts to at least two operators. UptimeRobot Free currently checks every five minutes; use a faster interval if the store’s outage tolerance requires it. See [UptimeRobot monitoring intervals](https://help.uptimerobot.com/en/articles/11360876-what-is-a-monitoring-interval).
- [ ] Add a second HTTP(S) monitor for the storefront home page. Check the deployed frontend and API separately so an outage in one is visible.
- [ ] Treat `/health` as a process/HTTP check only. It does not prove PostgreSQL, Supabase Auth, Razorpay, or email are healthy; use the checkout smoke check and provider dashboards for those dependencies.
- [ ] Configure error tracking on both apps (recommended: separate Sentry frontend and backend projects). Set `VITE_SENTRY_DSN` on the frontend and `SENTRY_DSN` on the server only after the SDKs are initialized in each app. Verify a controlled test exception reaches each project, then remove the test trigger.
- [ ] Upload source maps for the frontend production release so errors point to source files. Keep Sentry sampling appropriate for the store’s traffic and budget.
- [ ] Scrub or avoid sending authorization headers, Supabase/Razorpay secrets, webhook signatures, full request bodies, shipping addresses, and payment details. Do not enable session replay on checkout unless it is configured to mask sensitive fields.
- [ ] Keep platform logs enabled for request status and server errors. Alert on repeated 5xx responses, webhook verification/processing failures, database connection errors, email provider failures, and payment/order amount mismatches.

Sentry’s current React and Node SDK guidance is in [Sentry for React](https://docs.sentry.io/platforms/javascript/guides/react/) and [Sentry for Node.js](https://docs.sentry.io/platforms/javascript/guides/node/). The SDKs and DSNs are not yet wired into this repository; configure and verify them before checking this section complete.

## Database and cover-image backups

- [ ] In Supabase Dashboard, open **Database → Backups** and verify the project’s backup schedule and retention. Supabase currently provides daily backups on Pro, Team, and Enterprise; Free projects should create and retain their own off-site logical exports using the Supabase CLI `db dump` or `pg_dump`.
- [ ] Store backup files encrypted in a location separate from the Supabase project. Limit access to operators who need restore capability.
- [ ] Supabase database backups include Storage metadata, not the actual cover image objects. Back up the `book-covers` object content separately (or keep reproducible copies of uploaded covers in controlled object storage).
- [ ] Take a logical backup before schema/RPC changes and keep migrations in version control.
- [ ] At least quarterly, restore a backup into a disposable project and verify profiles, books, order history, policies, RPC functions, and cover objects. Record restore duration and any missing steps.

Supabase’s current backup coverage, retention, restore downtime, and Storage limitation are documented in [Database Backups](https://supabase.com/docs/guides/platform/backups). Backup availability and retention depend on the current plan; confirm them in the project dashboard.

## Incident checklist: payment, webhook, inventory, or dispute

1. **Preserve evidence.** Record the internal order UUID, Razorpay order/payment IDs, UTC timestamps, webhook delivery ID if available, and relevant server log references. Do not copy secrets, signatures, addresses, or full payment payloads into tickets.
2. **Verify with Razorpay.** Check the payment state and amount in the Live Dashboard. Treat the browser checkout callback as a user-interface signal only; the verified server webhook and provider’s payment record determine payment state.
3. **Inspect the application order.** Confirm `razorpay_order_id`, currency, expected amount, `razorpay_payment_id`, order status, order items, and current stock. Do not manually mark an order paid or decrement stock while payment state is uncertain.
4. **If a valid webhook was missed,** inspect the configured endpoint and delivery result, correct the cause, then use Razorpay’s resend/retry action. The payment RPC is designed to be idempotent; verify status and stock after replay.
5. **If payment is captured but fulfillment failed,** keep the order/payment evidence, alert the owner/operator, and reconcile the order against stock before retrying fulfillment. If stock cannot be supplied, use Razorpay’s authorized refund process and record the resulting refund reference/status through the approved operational procedure.
6. **For a customer dispute,** preserve the order item price/title snapshots, shipping and fulfillment evidence, provider payment/settlement details, and customer communications. Restrict this evidence to staff who need it.
7. **For suspected data loss,** pause writes if safe to do so, take a current export of surviving data, choose a restore point, and restore to a separate project first when possible. Validate it before switching production connections; a restore can cause downtime and removes changes after the selected point.
8. **Close the incident** with a short record of customer impact, financial action/refund, root cause, recovery time, and follow-up owner.

## Routine after launch

| Cadence | Checks |
|---|---|
| Daily, first week | Review uptime alerts, API 5xx/error logs, Razorpay webhook deliveries, captured payments awaiting fulfillment, failed emails, and settlement/payment exceptions. |
| Weekly | Review order/payment reconciliation, inventory anomalies, failed webhook retries, Supabase usage, storage growth, and support/dispute reports. Confirm the latest backup/export exists. |
| Monthly | Review operator access and secret rotation, run a test checkout in Test Mode, verify a sample cover URL, inspect dependency updates, and review error-monitoring noise and alert recipients. |
| Quarterly | Perform a restore drill in a disposable Supabase project and update this runbook with actual restore steps and timing. |
