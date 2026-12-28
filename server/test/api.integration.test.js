import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createHmac } from 'node:crypto';

const { fakeAdmin, fakeAuthClient, fulfillmentRpc } = vi.hoisted(() => {
  const fixture = {
    profiles: {
      'customer-token': { id: '00000000-0000-4000-8000-000000000001', role: 'customer', full_name: 'Casey Customer' },
      'seller-token': { id: '00000000-0000-4000-8000-000000000002', role: 'seller', full_name: 'Sam Seller' },
      'owner-token': { id: '00000000-0000-4000-8000-000000000003', role: 'owner', full_name: 'Olive Owner' },
    },
    orders: new Map(),
    books: [],
    lastBuilder: null,
  };
  const rpc = vi.fn();
  const authClient = { auth: { signUp: vi.fn(), signInWithPassword: vi.fn() } };
  const admin = {
    fixture,
    auth: {
      getUser: vi.fn(async (token) => fixture.profiles[token]
        ? { data: { user: { id: fixture.profiles[token].id, email: `${token}@example.test` } }, error: null }
        : { data: { user: null }, error: new Error('invalid token') }),
    },
    rpc,
    from: vi.fn((table) => {
      const state = { id: null, filters: [], range: [0, 49], inserted: null };
      const builder = {
        select: vi.fn(() => builder),
        insert: vi.fn((value) => { state.inserted = value; return builder; }),
        single: vi.fn(async () => ({ data: { id: BOOK_ID, ...state.inserted }, error: null })),
        eq: vi.fn((field, value) => { if (field === 'id') state.id = value; state.filters.push([field, value]); return builder; }),
        maybeSingle: vi.fn(async () => {
          if (table === 'profiles') return { data: Object.values(fixture.profiles).find((profile) => profile.id === state.id) || null, error: null };
          if (table === 'orders') return { data: fixture.orders.get(state.id) || null, error: null };
          return { data: null, error: null };
        }),
        order: vi.fn(() => builder),
        range: vi.fn((start, end) => { state.range = [start, end]; return builder; }),
        or: vi.fn(() => builder),
        ilike: vi.fn(() => builder),
        gte: vi.fn(() => builder),
        lte: vi.fn(() => builder),
        then: (resolve, reject) => Promise.resolve({ data: fixture.books.slice(state.range[0], state.range[1] + 1), error: null, count: fixture.books.length }).then(resolve, reject),
      };
      fixture.lastBuilder = builder;
      return builder;
    }),
  };
  return { fakeAdmin: admin, fakeAuthClient: authClient, fulfillmentRpc: rpc };
});

process.env.PORT ||= '4000';
process.env.CLIENT_URL = 'http://localhost:5173,https://book-storefrontenf.vercel.app';
process.env.SUPABASE_URL ||= 'https://example.supabase.co';
process.env.SUPABASE_ANON_KEY ||= 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-service-role-key';
process.env.RAZORPAY_WEBHOOK_SECRET = 'integration-test-webhook-secret';

vi.mock('../src/config/supabase.js', () => ({ supabaseAdmin: fakeAdmin, supabaseAuth: fakeAuthClient }));
vi.mock('../src/config/razorpay.js', () => ({ razorpay: null, razorpayKeyId: '' }));
vi.mock('../src/services/orders.service.js', () => ({
  createPendingOrder: vi.fn(async ({ customerId, items, shippingAddress, shippingFee }) => ({
    data: {
      id: '00000000-0000-4000-8000-000000000099',
      customer_id: customerId,
      status: 'pending_payment',
      subtotal: 250,
      shipping_fee: shippingFee,
      total_amount: 250 + shippingFee,
      shipping_address: shippingAddress,
      order_items: items.map((item) => ({ ...item, title_snapshot: 'Server-priced book', price_snapshot: 250 })),
    },
    error: null,
  })),
}));

const { default: app } = await import('../src/app.js');
const CUSTOMER = 'Bearer customer-token';
const SELLER = 'Bearer seller-token';
const ORDER_ID = '00000000-0000-4000-8000-000000000099';
const BOOK_ID = '00000000-0000-4000-8000-000000000010';

beforeEach(() => {
  fakeAdmin.fixture.books = [
    { id: BOOK_ID, title: 'The Example Book', author: 'A. Writer', category: 'Fiction', price: 250, is_active: true },
    { id: '00000000-0000-4000-8000-000000000011', title: 'Another Book', author: 'B. Writer', category: 'History', price: 500, is_active: true },
  ];
  fakeAdmin.fixture.orders.clear();
  fulfillmentRpc.mockReset();
  fakeAuthClient.auth.signUp.mockReset();
  fakeAuthClient.auth.signInWithPassword.mockReset();
});

describe('bookstore API integration', () => {
  it('serves the platform health endpoint', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
  });

  it('allows local and deployed storefront origins while blocking other browser origins', async () => {
    const local = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    const deployed = await request(app).get('/api/health').set('Origin', 'https://book-storefrontenf.vercel.app');
    const unknown = await request(app).get('/api/health').set('Origin', 'https://attacker.example');
    expect(local.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(deployed.headers['access-control-allow-origin']).toBe('https://book-storefrontenf.vercel.app');
    expect(unknown.status).toBe(403);
  });

  it('creates customer or seller accounts through Supabase Auth and rejects owner self-assignment', async () => {
    fakeAuthClient.auth.signUp.mockResolvedValue({ data: { user: { id: 'test-user' }, session: null }, error: null });
    const forbidden = await request(app).post('/api/auth/register').send({ email: 'owner@example.test', password: 'password123', full_name: 'Owner', role: 'owner' });
    expect(forbidden.status).toBe(400);
    expect(fakeAuthClient.auth.signUp).not.toHaveBeenCalled();

    const response = await request(app).post('/api/auth/register').send({ email: 'seller@example.test', password: 'password123', full_name: 'Seller', role: 'seller' });
    expect(response.status).toBe(201);
    expect(fakeAuthClient.auth.signUp).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({
        emailRedirectTo: 'http://localhost:5173/',
        data: { full_name: 'Seller', requested_role: 'seller' },
      }),
    }));
    const deployed = await request(app).post('/api/auth/register')
      .set('Origin', 'https://book-storefrontenf.vercel.app')
      .send({ email: 'deployed@example.test', password: 'password123', full_name: 'Deployed', role: 'customer' });
    expect(deployed.status).toBe(201);
    expect(fakeAuthClient.auth.signUp).toHaveBeenLastCalledWith(expect.objectContaining({
      options: expect.objectContaining({ emailRedirectTo: 'https://book-storefrontenf.vercel.app/' }),
    }));
  });

  it('signs in and returns a Supabase session for the browser client', async () => {
    const session = { access_token: 'test-access', refresh_token: 'test-refresh', expires_in: 3600, token_type: 'bearer' };
    fakeAuthClient.auth.signInWithPassword.mockResolvedValue({ data: { user: { id: 'test-user', email: 'reader@example.test' }, session }, error: null });
    const response = await request(app).post('/api/auth/login').send({ email: 'reader@example.test', password: 'password123' });
    expect(response.status).toBe(200);
    expect(response.body.data.session.access_token).toBe('test-access');
  });

  it('revokes an authenticated session through Supabase Auth on sign-out', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const response = await request(app).post('/api/auth/logout').set('Authorization', CUSTOMER);
      expect(response.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledWith('https://example.supabase.co/auth/v1/logout', expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer customer-token' }),
      }));
    } finally { vi.unstubAllGlobals(); }
  });

  it('limits managed book listings to sellers and owners', async () => {
    const denied = await request(app).get('/api/books/manage').set('Authorization', CUSTOMER);
    const allowed = await request(app).get('/api/books/manage').set('Authorization', SELLER);
    expect(denied.status).toBe(403);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.books).toHaveLength(2);
  });

  it('returns owner dashboard statistics only to owners', async () => {
    fulfillmentRpc.mockResolvedValue({ data: { books: 8, active_books: 7, customers: 5, sellers: 2, orders: 12 }, error: null });
    const denied = await request(app).get('/api/dashboard/owner').set('Authorization', CUSTOMER);
    const allowed = await request(app).get('/api/dashboard/owner').set('Authorization', 'Bearer owner-token');
    expect(denied.status).toBe(403);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.orders).toBe(12);
  });

  it('lists books with search, category, price filter, sorting, and pagination', async () => {
    const response = await request(app).get('/api/books?q=example&category=Fiction&minPrice=100&maxPrice=400&sort=price_asc&page=1&limit=1');
    expect(response.status).toBe(200);
    expect(response.body.data.books).toHaveLength(1);
    expect(response.body.data.pagination).toMatchObject({ page: 1, limit: 1, total: 2 });
    expect(fakeAdmin.fixture.lastBuilder.or).toHaveBeenCalledWith(expect.stringContaining('example'));
    expect(fakeAdmin.fixture.lastBuilder.ilike).toHaveBeenCalledWith('category', 'Fiction');
    expect(fakeAdmin.fixture.lastBuilder.gte).toHaveBeenCalledWith('price', 100);
    expect(fakeAdmin.fixture.lastBuilder.lte).toHaveBeenCalledWith('price', 400);
    expect(fakeAdmin.fixture.lastBuilder.range).toHaveBeenCalledWith(0, 0);
  });

  it('returns 403 when a customer attempts to create or edit a book', async () => {
    const create = await request(app).post('/api/books').set('Authorization', CUSTOMER).send({ title: 'Nope' });
    const update = await request(app).patch(`/api/books/${BOOK_ID}`).set('Authorization', CUSTOMER).send({ stock: 5 });
    expect(create.status).toBe(403);
    expect(update.status).toBe(403);
  });

  it('allows sellers but rejects owners from creating book listings', async () => {
    const payload = { title: 'Seller Book', author: 'A. Author', mrp: 250, cover_urls: ['https://images.example/book-front.jpg'] };
    const ownerRequest = await request(app).post('/api/books').set('Authorization', 'Bearer owner-token').send(payload);
    const sellerRequest = await request(app).post('/api/books').set('Authorization', SELLER).send(payload);
    expect(ownerRequest.status).toBe(403);
    expect(sellerRequest.status).toBe(201);
    expect(sellerRequest.body.data.seller_id).toBe(fakeAdmin.fixture.profiles['seller-token'].id);
    expect(fakeAdmin.fixture.lastBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({
      title: payload.title,
      author: payload.author,
      mrp: 250,
      price: 250,
      stock: 1,
      category: null,
      cover_urls: payload.cover_urls,
    }));
  });

  it('requires title, author, MRP, and at least one image for a seller listing', async () => {
    const response = await request(app).post('/api/books').set('Authorization', SELLER).send({
      title: 'Needs an image', author: 'A. Author', mrp: 250,
    });
    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/book images/i);
  });

  it('returns 403 when a customer requests another customer’s order', async () => {
    fakeAdmin.fixture.orders.set(ORDER_ID, {
      id: ORDER_ID,
      customer_id: '00000000-0000-4000-8000-000000000004',
      order_items: [],
    });
    const response = await request(app).get(`/api/orders/${ORDER_ID}`).set('Authorization', CUSTOMER);
    expect(response.status).toBe(403);
  });

  it('ignores client price fields and passes only book IDs and quantities to order creation', async () => {
    const response = await request(app).post('/api/orders').set('Authorization', CUSTOMER).send({
      items: [{ book_id: BOOK_ID, quantity: 1, price: 0.01, unit_price: 0.01 }],
      shipping_address: { name: 'Casey', phone: '1234567890', line1: '1 Main Street', city: 'Pune', state: 'MH', pincode: '411001', total_amount: 0.01 },
    });
    const { createPendingOrder } = await import('../src/services/orders.service.js');
    expect(response.status).toBe(201);
    expect(response.body.data.total_amount).toBe(250);
    expect(createPendingOrder).toHaveBeenCalledWith(expect.objectContaining({
      items: [{ book_id: BOOK_ID, quantity: 1 }],
      shippingAddress: { name: 'Casey', phone: '1234567890', line1: '1 Main Street', city: 'Pune', state: 'MH', pincode: '411001' },
    }));
    expect(createPendingOrder.mock.calls[0][0].items[0]).not.toHaveProperty('price');
  });

  it('rejects an invalid Razorpay webhook signature', async () => {
    const response = await request(app).post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', '0'.repeat(64))
      .send({ event: 'payment.captured' });
    expect(response.status).toBe(400);
  });

  it('acknowledges duplicate captured webhooks through the idempotent payment RPC', async () => {
    fulfillmentRpc.mockResolvedValue({ data: { processed: true, idempotent: true, order_id: ORDER_ID }, error: null });
    const payload = Buffer.from(JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_test_duplicate', order_id: 'order_test_duplicate', amount: 25000, currency: 'INR', status: 'captured' } } },
    }));
    const signature = createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(payload).digest('hex');
    const sendEvent = () => request(app).post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json').set('x-razorpay-signature', signature).send(payload.toString('utf8'));

    const first = await sendEvent();
    const duplicate = await sendEvent();
    expect(first.status).toBe(200);
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.idempotent).toBe(true);
    expect(fulfillmentRpc).toHaveBeenCalledTimes(2);
    expect(fulfillmentRpc).toHaveBeenCalledWith('confirm_razorpay_payment', expect.objectContaining({
      p_razorpay_order_id: 'order_test_duplicate', p_payment_id: 'pay_test_duplicate', p_amount_paise: 25000,
    }));
  });
});
