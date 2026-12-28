import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function CustomerDashboard() {
  const { profile, session } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOrders = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    setError('');
    try {
      const result = await apiFetch('/orders/my-orders?limit=50', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      setOrders(result.data?.orders || []);
    } catch (requestError) {
      setError(requestError.message || 'Your orders could not be loaded.');
    } finally { setLoading(false); }
  }, [session?.access_token]);

  useEffect(() => { loadOrders(); }, [loadOrders]);

  return <main className="page-shell py-12 sm:py-16">
    <p className="eyebrow">Your reading life</p>
    <h1 className="mt-3 font-display text-4xl text-ink">Welcome{profile?.full_name ? `, ${profile.full_name}` : ''}.</h1>
    <p className="mt-3 text-muted">Your recent purchases and delivery progress are collected here.</p>
    <section className="mt-9" aria-labelledby="customer-orders-title">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="customer-orders-title" className="font-display text-2xl text-ink">Your orders</h2><p className="mt-1 text-sm text-muted">Order history and payment status</p></div><Button variant="secondary" onClick={loadOrders} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh orders'}</Button></div>
      {error && <p role="alert" className="mt-5 rounded-xl border border-line bg-white p-4 text-sm text-red-700">{error}</p>}
      {loading && <p role="status" className="mt-5 text-sm text-muted">Loading your orders…</p>}
      {!loading && !error && orders.length === 0 && <div className="mt-5 rounded-2xl border border-line bg-white p-7"><p className="font-display text-xl text-ink">No orders yet</p><p className="mt-2 text-sm text-muted">When you find your next good read, its order will appear here.</p><Button as={Link} to="/books" className="mt-5">Browse books</Button></div>}
      {!loading && orders.length > 0 && <ul className="mt-5 grid gap-4">{orders.map((order) => <li key={order.id} className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs text-muted">Order {order.id.slice(0, 8).toUpperCase()} · {new Date(order.created_at).toLocaleDateString()}</p><p className="mt-2 font-display text-xl text-ink">{order.order_items?.length || 0} {order.order_items?.length === 1 ? 'book' : 'books'}</p></div><span className="rounded-full bg-[#F5EFE8] px-3 py-1.5 text-xs font-semibold capitalize text-accent">{String(order.status).replaceAll('_', ' ')}</span></div>
        <ul className="mt-4 divide-y divide-line">{(order.order_items || []).map((item) => <li key={item.id} className="flex justify-between gap-4 py-2 text-sm"><span className="text-muted">{item.title_snapshot} × {item.quantity}</span><span className="shrink-0 tabular-nums text-ink">{money(Number(item.price_snapshot) * item.quantity)}</span></li>)}</ul>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"><p className="text-sm text-muted">Total <strong className="ml-2 tabular-nums text-ink">{money(order.total_amount)}</strong></p><Button as={Link} to={`/orders/${order.id}`} variant="secondary" className="!py-2">Order details</Button></div>
      </li>)}</ul>}
    </section>
  </main>;
}
