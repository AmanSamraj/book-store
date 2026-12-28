import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';
import { uploadBookCover } from '../services/bookCoverUpload.js';

const money = (value) => `â‚¹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const emptyBook = { title: '', author: '', category: '', price: '', mrp: '', stock: '1', isbn: '', description: '', language: '', binding: '', weight_grams: '' };

export default function SellerDashboard() {
  const { user, session } = useAuth();
  const [books, setBooks] = useState([]);
  const [orders, setOrders] = useState([]);
  const [form, setForm] = useState(emptyBook);
  const [coverUrls, setCoverUrls] = useState([]);
  const [coverPreviews, setCoverPreviews] = useState([]);
  const [coverUploading, setCoverUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!session?.access_token) return;
    if (!silent) setLoading(true);
    if (!silent) setError('');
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
    } finally { if (!silent) setLoading(false); }
  }, [session?.access_token]);

  useEffect(() => {
    loadDashboard();
    const interval = window.setInterval(() => loadDashboard({ silent: true }), 30_000);
    return () => window.clearInterval(interval);
  }, [loadDashboard]);
  useEffect(() => () => {
    coverPreviews.forEach((url) => { if (url.startsWith('blob:')) URL.revokeObjectURL(url); });
  }, [coverPreviews]);

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleCoverUpload(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    if (files.length > 5) { setError('Choose up to 5 book images.'); event.target.value = ''; return; }
    if (coverUrls.length + files.length > 5) { setError('A book can have up to 5 images in total.'); event.target.value = ''; return; }
    setError('');
    setMessage('');
    const previews = files.map((file) => URL.createObjectURL(file));
    setCoverPreviews((current) => [...current, ...previews]);
    setCoverUploading(true);
    try {
      const uploaded = await Promise.all(files.map((file) => uploadBookCover(file, user?.id)));
      setCoverUrls((current) => [...current, ...uploaded]);
      setCoverPreviews((current) => [...current.filter((url) => !previews.includes(url)), ...uploaded]);
      setMessage(`${uploaded.length} book image${uploaded.length === 1 ? '' : 's'} uploaded.`);
    } catch (uploadError) {
      setCoverPreviews((current) => current.filter((url) => !previews.includes(url)));
      setError(uploadError.message || 'The cover image could not be uploaded.');
    } finally {
      setCoverUploading(false);
      event.target.value = '';
    }
  }

  async function createListing(event) {
    event.preventDefault();
    if (!session?.access_token) return;
    if (coverUrls.length < 1) {
      setError('Add at least one book photo before publishing.');
      return;
    }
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
          category: form.category || null,
          ...(form.price !== '' ? { price: Number(form.price) } : {}),
          stock: form.stock === '' ? 1 : Number(form.stock),
          isbn: form.isbn || null,
          description: form.description || null,
          cover_url: coverUrls[0] || null,
          cover_urls: coverUrls,
          mrp: form.mrp === '' ? null : Number(form.mrp),
          language: form.language || null,
          binding: form.binding || null,
          weight_grams: form.weight_grams === '' ? null : Number(form.weight_grams),
        }),
      });
      setBooks((current) => [result.data, ...current]);
      setForm(emptyBook);
      setCoverUrls([]);
      setCoverPreviews([]);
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
    if (!session?.access_token || !window.confirm(`Remove â€œ${book.title}â€ from the storefront?`)) return;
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
    <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="mt-3 font-display text-4xl text-ink">Seller dashboard</h1><p className="mt-3 text-muted">Add books, keep stock current, and move paid orders toward delivery.</p></div><Button variant="secondary" onClick={loadDashboard} disabled={loading}>{loading ? 'Refreshingâ€¦' : 'Refresh'}</Button></div>
    {error && <p role="alert" className="mt-5 rounded-xl border border-line bg-white p-4 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mt-5 rounded-xl border border-line bg-white p-4 text-sm text-olive-dark">{message}</p>}

    <section id="list-your-books" className="mt-8 rounded-2xl border border-line bg-white p-5 sm:p-7" aria-labelledby="new-book-title">
      <h2 id="new-book-title" className="font-display text-2xl text-ink">List Your Books</h2>
      <p className="mt-2 text-sm text-muted">Add the book details and up to five photos. Your seller account is attached automatically.</p>
      <form onSubmit={createListing} className="mt-5 grid gap-4 sm:grid-cols-2">
        <Input id="book-title" name="title" label="Title" value={form.title} onChange={updateForm} maxLength={300} required />
        <Input id="book-author" name="author" label="Author" value={form.author} onChange={updateForm} maxLength={300} required />
        <Input id="book-category" name="category" label="Category (optional)" value={form.category} onChange={updateForm} maxLength={120} />
        <Input id="book-isbn" name="isbn" label="ISBN" value={form.isbn} onChange={updateForm} maxLength={300} />
        <Input id="book-mrp" name="mrp" label="MRP (INR)" type="number" min="0.01" max="99999999.99" step="0.01" value={form.mrp} onChange={updateForm} required />
        <Input id="book-price" name="price" label="Selling price (optional; defaults to MRP)" type="number" min="0" max="99999999.99" step="0.01" value={form.price} onChange={updateForm} />
        <Input id="book-stock" name="stock" label="Opening stock (defaults to 1)" type="number" min="0" max="2147483647" step="1" value={form.stock} onChange={updateForm} />
        <Input id="book-language" name="language" label="Language" value={form.language} onChange={updateForm} maxLength={300} />
        <label className="block text-sm font-medium text-ink" htmlFor="book-binding">Binding<select id="book-binding" name="binding" value={form.binding} onChange={updateForm} className="mt-2 block w-full rounded-xl border border-line bg-paper px-4 py-3 text-ink"><option value="paperback">Paperback</option><option value="hardcover">Hardcover</option></select></label>
        <Input id="book-weight" name="weight_grams" label="Weight (grams)" type="number" min="0" max="2147483647" step="1" value={form.weight_grams} onChange={updateForm} />
        <label className="block text-sm font-medium text-ink sm:col-span-2" htmlFor="book-description">Description<textarea id="book-description" name="description" value={form.description} onChange={updateForm} maxLength={10000} rows={3} className="mt-2 block w-full rounded-xl border border-line bg-paper px-4 py-3 text-ink" /></label>
        <div className="sm:col-span-2"><label className="block text-sm font-medium text-ink" htmlFor="book-covers">Book photos (required; 1–5; JPEG, PNG, WebP; max 2 MB each)</label><input id="book-covers" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={handleCoverUpload} disabled={saving || coverUploading || coverUrls.length >= 5} className="mt-2 block w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium" />
          <p className="mt-1 text-xs text-muted">{coverUrls.length}/5 uploaded. Add front, back, and inside pages if available.</p>
          {coverUploading && <p className="mt-2 text-xs text-muted" role="status">Uploading book photos…</p>}
          {coverPreviews.length > 0 && <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">{coverPreviews.map((url, index) => <div key={`${url}-${index}`} className="overflow-hidden rounded-xl border border-line bg-paper"><img src={url} alt={`Book photo ${index + 1} preview`} width="160" height="240" className="aspect-[2/3] w-full object-cover" /><p className="px-2 py-1.5 text-xs text-muted">Photo {index + 1}{index === 0 ? ' · Main' : ''}</p></div>)}</div>}
        </div>
        <Button type="submit" disabled={saving || coverUploading} className="w-fit sm:col-span-2">{saving ? 'Creating listing…' : coverUploading ? 'Uploading photos…' : 'Publish book listing'}</Button>
      </form>
    </section>
    <section className="mt-10" aria-labelledby="seller-books-title">
      <h2 id="seller-books-title" className="font-display text-2xl text-ink">Your listings</h2>
      {loading ? <p role="status" className="mt-4 text-sm text-muted">Loading listingsâ€¦</p> : books.length === 0 ? <p className="mt-4 rounded-xl border border-line bg-white p-5 text-sm text-muted">You have not listed a book yet.</p> : <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-white"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-paper text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-3">Book</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Stock</th><th className="px-4 py-3">Listing</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-line">{books.map((book) => <tr key={book.id}><td className="px-4 py-3"><span className="font-medium text-ink">{book.title}</span><span className="mt-1 block text-xs text-muted">{book.author}</span></td><td className="px-4 py-3 tabular-nums">{money(book.price)}</td><td className="px-4 py-3"><input aria-label={`Stock for ${book.title}`} type="number" min="0" step="1" defaultValue={book.stock} onBlur={(event) => { if (Number(event.target.value) !== Number(book.stock)) updateStock(book, event.target.value); }} className="w-20 rounded-lg border border-line bg-paper px-2 py-1.5" /></td><td className="px-4 py-3"><span className="capitalize text-muted">{book.is_active ? 'Active' : 'Inactive'}</span></td><td className="px-4 py-3">{book.is_active && <button type="button" onClick={() => deactivateBook(book)} className="text-xs font-medium text-accent underline">Deactivate</button>}</td></tr>)}</tbody></table></div>}
    </section>

    <section className="mt-10" aria-labelledby="seller-orders-title">
      <h2 id="seller-orders-title" className="font-display text-2xl text-ink">Orders for your books</h2>
      {loading ? <p role="status" className="mt-4 text-sm text-muted">Loading seller ordersâ€¦</p> : orders.length === 0 ? <p className="mt-4 rounded-xl border border-line bg-white p-5 text-sm text-muted">Seller order items will appear here after checkout.</p> : <div className="mt-4 grid gap-3">{orders.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-white p-4"><div><p className="font-medium text-ink">{item.title_snapshot} Ã— {item.quantity}</p><p className="mt-1 text-xs text-muted">Order {item.order_id.slice(0, 8).toUpperCase()} Â· {item.order?.shipping_address?.city || 'City unavailable'}, {item.order?.shipping_address?.pincode || ''}</p></div><div className="flex items-center gap-3"><span className="text-xs capitalize text-muted">{String(item.order?.status || 'unknown').replaceAll('_', ' ')}</span>{['paid', 'shipped'].includes(item.order?.status) && <Button variant="secondary" className="!px-3 !py-2 text-xs" onClick={() => advanceOrder(item)}>Mark {item.order.status === 'paid' ? 'shipped' : 'delivered'}</Button>}</div></article>)}</div>}
    </section>
  </main>;
}
