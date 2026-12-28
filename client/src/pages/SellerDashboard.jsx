import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';
import { uploadBookCover } from '../services/bookCoverUpload.js';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const emptyBook = { title: '', author: '', category: '', price: '', stock: '', isbn: '', description: '' };

export default function SellerDashboard() {
  const { user, session } = useAuth();
  const [books, setBooks] = useState([]);
  const [orders, setOrders] = useState([]);
  const [form, setForm] = useState(emptyBook);
  const [coverUrl, setCoverUrl] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    setError('');
    const headers = { Authorization: `Bearer ${session.access_token}` };
    try {
      const [bookResult, orderResult] = await Promise.all([
        apiFetch('/books/manage?limit=50', { headers }),
        apiFetch('/orders/seller-orders?limit=50', { headers }),
      ]);
      setBooks(bookResult.data?.books || []);
      setOrders(orderResult.data?.items || []);
    } catch (requestError) {
      setError(requestError.message || 'Your seller dashboard could not be loaded.');
    } finally { setLoading(false); }
  }, [session?.access_token]);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleCoverUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    setMessage('');
    try {
      setCoverUrl(await uploadBookCover(file, user?.id));
      setMessage('Cover uploaded and attached to the listing form.');
    } catch (uploadError) {
      setError(uploadError.message || 'The cover image could not be uploaded.');
    } finally { event.target.value = ''; }
  }

  async function createListing(event) {
    event.preventDefault();
    if (!session?.access_token) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const result = await apiFetch('/books', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          title: form.title,
          author: form.author,
          category: form.category,
          price: Number(form.price),
          stock: Number(form.stock),
          isbn: form.isbn || null,
          description: form.description || null,
          cover_url: coverUrl || null,
        }),
      });
      setBooks((current) => [result.data, ...current]);
      setForm(emptyBook);
      setCoverUrl('');
      setMessage('Book listing created.');
    } catch (requestError) {
      setError(requestError.message || 'The listing could not be created.');
    } finally { setSaving(false); }
  }

  async function updateStock(book, nextStock) {
    if (!session?.access_token) return;
    const stock = Number(nextStock);
    if (!Number.isInteger(stock) || stock < 0) return;
    try {
      const result = await apiFetch(`/books/${book.id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ stock }),
      });
      setBooks((current) => current.map((item) => item.id === book.id ? result.data : item));
    } catch (requestError) { setError(requestError.message || 'Stock could not be updated.'); }
  }

  async function deactivateBook(book) {
    if (!session?.access_token || !window.confirm(`Remove “${book.title}” from the storefront?`)) return;
    try {
      await apiFetch(`/books/${book.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${session.access_token}` } });
      setBooks((current) => current.map((item) => item.id === book.id ? { ...item, is_active: false } : item));
      setMessage('Listing deactivated. Past order references are preserved.');
    } catch (requestError) { setError(requestError.message || 'The listing could not be deactivated.'); }
  }

  async function advanceOrder(item) {
    if (!session?.access_token) return;
    const nextStatus = item.order?.status === 'paid' ? 'shipped' : item.order?.status === 'shipped' ? 'delivered' : null;
    if (!nextStatus) return;
    try {
      await apiFetch(`/orders/${item.order_id}/status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ status: nextStatus }),
      });
      setOrders((current) => current.map((orderItem) => orderItem.order_id === item.order_id
        ? { ...orderItem, order: { ...orderItem.order, status: nextStatus } } : orderItem));
    } catch (requestError) { setError(requestError.message || 'Order status could not be updated.'); }
  }

  return <main className="page-shell py-12 sm:py-16">
    <p className="eyebrow">Your shop</p>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="mt-3 font-display text-4xl text-ink">Seller dashboard</h1><p className="mt-3 text-muted">Add books, keep stock current, and move paid orders toward delivery.</p></div><Button variant="secondary" onClick={loadDashboard} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</Button></div>
    {error && <p role="alert" className="mt-5 rounded-xl border border-line bg-white p-4 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mt-5 rounded-xl border border-line bg-white p-4 text-sm text-olive-dark">{message}</p>}

    <section className="mt-8 rounded-2xl border border-line bg-white p-5 sm:p-7" aria-labelledby="new-book-title">
      <h2 id="new-book-title" className="font-display text-2xl text-ink">Add a book</h2>
      <form onSubmit={createListing} className="mt-5 grid gap-4 sm:grid-cols-2">
        <Input id="book-title" name="title" label="Title" value={form.title} onChange={updateForm} maxLength={300} required />
        <Input id="book-author" name="author" label="Author" value={form.author} onChange={updateForm} maxLength={300} required />
        <Input id="book-category" name="category" label="Category" value={form.category} onChange={updateForm} maxLength={120} required />
        <Input id="book-isbn" name="isbn" label="ISBN (optional)" value={form.isbn} onChange={updateForm} maxLength={300} />
        <Input id="book-price" name="price" label="Price (INR)" type="number" min="0" max="99999999.99" step="0.01" value={form.price} onChange={updateForm} required />
        <Input id="book-stock" name="stock" label="Opening stock" type="number" min="0" max="2147483647" step="1" value={form.stock} onChange={updateForm} required />
        <label className="block text-sm font-medium text-ink sm:col-span-2" htmlFor="book-description">Description<textarea id="book-description" name="description" value={form.description} onChange={updateForm} maxLength={10000} rows={3} className="mt-2 block w-full rounded-xl border border-line bg-paper px-4 py-3 text-ink" /></label>
        <div className="sm:col-span-2"><label className="block text-sm font-medium text-ink" htmlFor="book-cover">Cover image (JPEG, PNG, WebP; max 2 MB)</label><input id="book-cover" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleCoverUpload} className="mt-2 block w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium" />{coverUrl && <p className="mt-2 truncate text-xs text-muted">Cover ready: {coverUrl}</p>}</div>
        <Button type="submit" disabled={saving} className="w-fit sm:col-span-2">{saving ? 'Creating listing…' : 'Create listing'}</Button>
      </form>
    </section>

    <section className="mt-10" aria-labelledby="seller-books-title">
      <h2 id="seller-books-title" className="font-display text-2xl text-ink">Your listings</h2>
      {loading ? <p role="status" className="mt-4 text-sm text-muted">Loading listings…</p> : books.length === 0 ? <p className="mt-4 rounded-xl border border-line bg-white p-5 text-sm text-muted">You have not listed a book yet.</p> : <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-white"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-paper text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-3">Book</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Stock</th><th className="px-4 py-3">Listing</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-line">{books.map((book) => <tr key={book.id}><td className="px-4 py-3"><span className="font-medium text-ink">{book.title}</span><span className="mt-1 block text-xs text-muted">{book.author}</span></td><td className="px-4 py-3 tabular-nums">{money(book.price)}</td><td className="px-4 py-3"><input aria-label={`Stock for ${book.title}`} type="number" min="0" step="1" defaultValue={book.stock} onBlur={(event) => { if (Number(event.target.value) !== Number(book.stock)) updateStock(book, event.target.value); }} className="w-20 rounded-lg border border-line bg-paper px-2 py-1.5" /></td><td className="px-4 py-3"><span className="capitalize text-muted">{book.is_active ? 'Active' : 'Inactive'}</span></td><td className="px-4 py-3">{book.is_active && <button type="button" onClick={() => deactivateBook(book)} className="text-xs font-medium text-accent underline">Deactivate</button>}</td></tr>)}</tbody></table></div>}
    </section>

    <section className="mt-10" aria-labelledby="seller-orders-title">
      <h2 id="seller-orders-title" className="font-display text-2xl text-ink">Orders for your books</h2>
      {loading ? <p role="status" className="mt-4 text-sm text-muted">Loading seller orders…</p> : orders.length === 0 ? <p className="mt-4 rounded-xl border border-line bg-white p-5 text-sm text-muted">Seller order items will appear here after checkout.</p> : <div className="mt-4 grid gap-3">{orders.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-white p-4"><div><p className="font-medium text-ink">{item.title_snapshot} × {item.quantity}</p><p className="mt-1 text-xs text-muted">Order {item.order_id.slice(0, 8).toUpperCase()} · {item.order?.shipping_address?.city || 'City unavailable'}, {item.order?.shipping_address?.pincode || ''}</p></div><div className="flex items-center gap-3"><span className="text-xs capitalize text-muted">{String(item.order?.status || 'unknown').replaceAll('_', ' ')}</span>{['paid', 'shipped'].includes(item.order?.status) && <Button variant="secondary" className="!px-3 !py-2 text-xs" onClick={() => advanceOrder(item)}>Mark {item.order.status === 'paid' ? 'shipped' : 'delivered'}</Button>}</div></article>)}</div>}
    </section>
  </main>;
}
