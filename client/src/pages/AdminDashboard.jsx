import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AdminDashboard() {
  const { session } = useAuth();
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    setError('');
    const headers = { Authorization: `Bearer ${session.access_token}` };
    try {
      const [statsResult, orderResult, bookResult] = await Promise.all([
        apiFetch('/dashboard/owner', { headers }),
        apiFetch('/orders?limit=12', { headers }),
        apiFetch('/books/manage?limit=12', { headers }),
      ]);
      setStats(statsResult.data || null);
      setOrders(orderResult.data?.orders || []);
      setBooks(bookResult.data?.books || []);
    } catch (requestError) {
      setError(requestError.message || 'The owner dashboard could not be loaded.');
    } finally { setLoading(false); }
  }, [session?.access_token]);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  async function toggleBook(book) {
    if (!session?.access_token) return;
    try {
      const result = await apiFetch(`/books/${book.id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ is_active: !book.is_active }),
      });
      setBooks((current) => current.map((item) => item.id === book.id ? result.data : item));
    } catch (requestError) { setError(requestError.message || 'Book listing could not be updated.'); }
  }

  const cards = [
    ['Active books', stats?.active_books],
    ['Customers', stats?.customers],
    ['Sellers', stats?.sellers],
    ['All orders', stats?.orders],
    ['Awaiting payment', stats?.pending_orders],
    ['Paid orders', stats?.paid_orders],
    ['Paid revenue', stats ? money(stats.paid_revenue) : null],
    ['Low stock (3 or fewer)', stats?.low_stock_books],
  ];

  return <main className="page-shell py-12 sm:py-16">
    <p className="eyebrow">Store management</p>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="mt-3 font-display text-4xl text-ink">Owner dashboard</h1><p className="mt-3 text-muted">Platform activity, order health, and catalog controls.</p></div><Button variant="secondary" onClick={loadDashboard} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh dashboard'}</Button></div>
    {error && <p role="alert" className="mt-5 rounded-xl border border-line bg-white p-4 text-sm text-red-700">{error}</p>}
    {loading && !stats ? <p role="status" className="mt-7 text-sm text-muted">Loading platform data…</p> : <section className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Platform statistics">{cards.map(([label, value]) => <article key={label} className="rounded-2xl border border-line bg-white p-5"><p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p><p className="mt-3 font-display text-2xl text-ink">{value ?? '—'}</p></article>)}</section>}

    <section className="mt-10" aria-labelledby="owner-orders-title">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="owner-orders-title" className="font-display text-2xl text-ink">Recent platform orders</h2><p className="mt-1 text-sm text-muted">Showing the latest {orders.length} of {stats?.orders ?? 0}</p></div></div>
      {!loading && orders.length === 0 ? <p className="mt-4 rounded-xl border border-line bg-white p-5 text-sm text-muted">No orders have been placed yet.</p> : <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-white"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-paper text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-3">Order</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Open</th></tr></thead><tbody className="divide-y divide-line">{orders.map((order) => <tr key={order.id}><td className="px-4 py-3 font-medium text-ink">{order.id.slice(0, 8).toUpperCase()}</td><td className="px-4 py-3 text-muted">{new Date(order.created_at).toLocaleDateString()}</td><td className="px-4 py-3 capitalize text-muted">{String(order.status).replaceAll('_', ' ')}</td><td className="px-4 py-3 tabular-nums">{money(order.total_amount)}</td><td className="px-4 py-3"><Link className="text-accent underline" to={`/orders/${order.id}`}>Details</Link></td></tr>)}</tbody></table></div>}
    </section>

    <section className="mt-10" aria-labelledby="owner-books-title">
      <h2 id="owner-books-title" className="font-display text-2xl text-ink">Catalog controls</h2>
      {!loading && books.length === 0 ? <p className="mt-4 rounded-xl border border-line bg-white p-5 text-sm text-muted">No catalog listings yet.</p> : <div className="mt-4 grid gap-3">{books.map((book) => <article key={book.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-white p-4"><div><p className="font-medium text-ink">{book.title}</p><p className="mt-1 text-xs text-muted">{book.author} · stock {book.stock} · {money(book.price)}</p></div><div className="flex items-center gap-3"><span className="text-xs capitalize text-muted">{book.is_active ? 'Active' : 'Inactive'}</span><Button variant="secondary" className="!px-3 !py-2 text-xs" onClick={() => toggleBook(book)}>{book.is_active ? 'Deactivate' : 'Reactivate'}</Button></div></article>)}</div>}
    </section>
  </main>;
}
