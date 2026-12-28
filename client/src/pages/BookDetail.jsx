import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { useCart } from '../context/CartContext.jsx';
import { apiFetch } from '../services/api.js';

const DEFAULT_TITLE = 'Chapter & Leaf — Books for slower days';

export default function BookDetail() {
  const { bookId } = useParams();
  const { addItem } = useCart();
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    apiFetch(`/books/${encodeURIComponent(bookId)}`, { signal: controller.signal })
      .then(({ data }) => setBook(data))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message || 'This book could not be found.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [bookId]);

  useEffect(() => {
    document.title = book ? `${book.title} by ${book.author} — Chapter & Leaf` : DEFAULT_TITLE;
    return () => { document.title = DEFAULT_TITLE; };
  }, [book?.title, book?.author]);

  if (loading) return <main className="page-shell py-16" role="status">Opening this book…</main>;
  if (error || !book) return <main className="page-shell py-16"><p className="eyebrow">A missing page</p><h1 className="mt-3 font-display text-4xl">We couldn’t find that book.</h1><p className="mt-3 text-muted">{error}</p><Button as={Link} to="/books" className="mt-6">Back to the shelves</Button></main>;

  return <main className="page-shell py-12">
    <Link to="/books" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={15} />All books</Link>
    <section className="mt-8 grid items-start gap-10 md:grid-cols-2">
      <div className="flex aspect-[2/3] max-h-[680px] items-center justify-center overflow-hidden rounded-3xl bg-[#E9E6D9] p-8">
        {book.cover_url ? <img src={book.cover_url} alt={`Cover of ${book.title}`} loading="lazy" width="600" height="900" className="h-full w-full rounded-xl object-contain" /> : <div className="flex aspect-[2/3] w-2/3 items-center justify-center rounded bg-olive px-8 text-center font-display text-3xl text-paper">{book.title}</div>}
      </div>
      <div>
        <p className="eyebrow">A good place to begin</p>
        <h1 className="mt-3 font-display text-4xl text-ink sm:text-5xl">{book.title}</h1>
        <p className="mt-3 text-muted">{book.author}</p>
        {book.description && <p className="mt-8 max-w-lg whitespace-pre-line leading-7 text-muted">{book.description}</p>}
        <p className="mt-6 text-xl font-semibold text-ink">₹{Number(book.price).toLocaleString('en-IN')}</p>
        <Button className="mt-5" disabled={Number(book.stock) < 1} onClick={() => addItem(book)}>{Number(book.stock) < 1 ? 'Sold out' : 'Add to bag'}</Button>
      </div>
    </section>
  </main>;
}
