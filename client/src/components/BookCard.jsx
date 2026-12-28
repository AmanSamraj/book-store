import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from './Button.jsx';
import { useCart } from '../context/CartContext.jsx';

export function BookCard({ book }) {
  const { addItem } = useCart();
  const [imageFailed, setImageFailed] = useState(false);
  const [added, setAdded] = useState(false);
  const price = Number(book.price);
  const inStock = Number(book.stock ?? 0) > 0;

  function addToCart() {
    addItem({ ...book, price });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1200);
  }

  return <article className="group min-w-0 rounded-xl border border-line bg-white p-2.5 sm:p-3">
    <Link to={`/books/${book.id}`} className="block overflow-hidden rounded-xl bg-[#F0EBE5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent" aria-label={`View ${book.title} by ${book.author}`}>
      <div className="relative aspect-[2/3] overflow-hidden">
        {book.cover_url && !imageFailed ? <img
          src={book.cover_url}
          alt={`Cover of ${book.title}`}
          loading="lazy"
          width="400"
          height="600"
          onError={() => setImageFailed(true)}
          className="aspect-[2/3] h-full w-full object-cover transition duration-300 group-hover:scale-[1.025]"
        /> : <div className="flex h-full w-full flex-col justify-between border-l-[7px] border-black/10 bg-[#D9C7B4] p-4 text-[#33271f] sm:p-5" aria-hidden="true">
          <span className="text-[9px] font-semibold uppercase tracking-[0.22em] opacity-70">Chapter &amp; Leaf</span>
          <span className="font-display text-lg leading-tight sm:text-2xl">{book.title}</span>
          <span className="text-xs text-black/65">{book.author}</span>
        </div>}
      </div>
    </Link>
    <div className="pt-3 sm:pt-4">
      <Link to={`/books/${book.id}`} className="block font-display text-base leading-snug text-ink hover:text-accent sm:text-lg">
        <span className="line-clamp-two">{book.title}</span>
      </Link>
      <p className="mt-1 truncate text-xs text-muted sm:text-sm">{book.author}</p>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold tabular-nums text-ink sm:text-base">₹{Number.isFinite(price) ? price.toLocaleString('en-IN') : '—'}</p>
        <Button variant="secondary" disabled={!inStock} onClick={addToCart} aria-label={inStock ? `Add ${book.title} to cart` : `${book.title} is out of stock`} className="!gap-1.5 !px-2.5 !py-2 text-xs sm:!px-3">
          <Plus size={14} />{!inStock ? 'Sold out' : added ? 'Added' : 'Add to Cart'}
        </Button>
      </div>
    </div>
  </article>;
}
