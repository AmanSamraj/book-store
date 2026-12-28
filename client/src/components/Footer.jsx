import { Link } from 'react-router-dom';
import { BookOpen } from 'lucide-react';

export function Footer() {
  return <footer className="mt-16 border-t border-line bg-white">
    <div className="page-shell grid gap-9 py-11 sm:grid-cols-2 lg:grid-cols-[1.3fr_0.8fr_1fr] lg:gap-14 lg:py-14">
      <div>
        <Link to="/" className="flex w-fit items-center gap-2 font-display text-lg text-ink"><BookOpen size={19} className="text-accent" />Chapter &amp; Leaf</Link>
        <p className="mt-3 max-w-sm text-sm leading-6 text-muted">A thoughtful little bookshop for stories, ideas, and the next thing you’ll want to read.</p>
      </div>
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-ink">Explore</h2>
        <div className="mt-4 flex flex-col items-start gap-3 text-sm text-muted">
          <Link to="/books" className="hover:text-accent">All books</Link>
          <Link to="/#categories" className="hover:text-accent">Browse categories</Link>
          <Link to="/cart" className="hover:text-accent">Your cart</Link>
        </div>
      </div>
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-ink">A hand if you need one</h2>
        <p className="mt-4 text-sm leading-6 text-muted">Questions about an order or a book?<br /><a href="mailto:hello@chapterandleaf.com" className="text-accent hover:underline">hello@chapterandleaf.com</a></p>
      </div>
    </div>
    <div className="border-t border-line"><div className="page-shell py-4 text-xs text-muted">© {new Date().getFullYear()} Chapter &amp; Leaf. Made for readers.</div></div>
  </footer>;
}
