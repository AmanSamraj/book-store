import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { useCart } from '../context/CartContext.jsx';
import { apiFetch } from '../services/api.js';

const DEFAULT_TITLE = 'Chapter & Leaf — Books for slower days';

export default function BookDetail() {
  const { bookId } = useParams();
  const { addItem } = useCart();
  const [book, setBook] = useState(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const touchStartX = useRef(null);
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

  useEffect(() => { setSelectedImage(0); }, [bookId]);

  useEffect(() => {
    document.title = book ? `${book.title} by ${book.author} — Chapter & Leaf` : DEFAULT_TITLE;
    return () => { document.title = DEFAULT_TITLE; };
  }, [book?.title, book?.author]);

  if (loading) return <main className="page-shell py-16" role="status">Opening this book…</main>;
  if (error || !book) return <main className="page-shell py-16"><p className="eyebrow">A missing page</p><h1 className="mt-3 font-display text-4xl">We couldn’t find that book.</h1><p className="mt-3 text-muted">{error}</p><Button as={Link} to="/books" className="mt-6">Back to the shelves</Button></main>;

  const gallery = [...new Set([...(Array.isArray(book.cover_urls) ? book.cover_urls : []), book.cover_url].filter(Boolean))].slice(0, 5);
  const activeImage = gallery[selectedImage];

  return <main className="page-shell py-12">
    <Link to="/books" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={15} />All books</Link>
    <section className="mt-8 grid items-start gap-10 md:grid-cols-2">
      <div>
        <div className="relative flex aspect-[2/3] max-h-[680px] items-center justify-center overflow-hidden rounded-3xl bg-[#E9E6D9] p-4 sm:p-8" onTouchStart={(event) => { touchStartX.current = event.changedTouches[0]?.clientX ?? null; }} onTouchEnd={(event) => { const endX = event.changedTouches[0]?.clientX; if (touchStartX.current !== null && endX !== undefined && Math.abs(endX - touchStartX.current) > 40 && gallery.length > 1) setSelectedImage((index) => (index + (endX < touchStartX.current ? 1 : -1) + gallery.length) % gallery.length); touchStartX.current = null; }}>
          {activeImage ? <img src={activeImage} alt={`${book.title} — photo ${selectedImage + 1} of ${gallery.length}`} loading={selectedImage === 0 ? 'eager' : 'lazy'} width="600" height="900" className="h-full w-full rounded-xl object-contain" /> : <div className="flex aspect-[2/3] w-2/3 items-center justify-center rounded bg-olive px-8 text-center font-display text-3xl text-paper">{book.title}</div>}
          {gallery.length > 1 && <><button type="button" aria-label="Previous book photo" onClick={() => setSelectedImage((index) => (index - 1 + gallery.length) % gallery.length)} className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-sm hover:bg-white"><ChevronLeft size={20} /></button><button type="button" aria-label="Next book photo" onClick={() => setSelectedImage((index) => (index + 1) % gallery.length)} className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-sm hover:bg-white"><ChevronRight size={20} /></button><span className="absolute bottom-3 right-3 rounded-full bg-ink/75 px-3 py-1 text-xs text-white">{selectedImage + 1} / {gallery.length}</span></>}
        </div>
        {gallery.length > 1 && <div className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Book photos">{gallery.map((url, index) => <button key={url} type="button" onClick={() => setSelectedImage(index)} aria-label={`Show book photo ${index + 1}`} aria-current={selectedImage === index} className={`shrink-0 overflow-hidden rounded-lg border-2 ${selectedImage === index ? 'border-accent' : 'border-transparent'}`}><img src={url} alt="" loading="lazy" width="72" height="108" className="aspect-[2/3] w-16 object-cover sm:w-[72px]" /></button>)}</div>}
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
