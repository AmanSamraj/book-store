import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowRight, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { BookCard } from '../components/BookCard.jsx';
import { Button } from '../components/Button.jsx';
import { apiFetch } from '../services/api.js';

const PAGE_SIZE = 12;
const CURATED_CATEGORIES = ['Fiction', 'Literary Fiction', 'Nature', 'Travel', 'Poetry', 'Children'];

function BookSkeleton() {
  return <div className="animate-pulse" aria-hidden="true">
    <div className="aspect-[2/3] rounded-xl bg-[#EEEAE4]" />
    <div className="mt-4 h-4 w-4/5 rounded bg-[#EEEAE4]" />
    <div className="mt-2 h-3 w-1/2 rounded bg-[#EEEAE4]" />
    <div className="mt-4 h-8 w-28 rounded-full bg-[#EEEAE4]" />
  </div>;
}

export default function HomePage({ showHero = true }) {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [books, setBooks] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const queryString = searchParams.toString();
  const query = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const sort = searchParams.get('sort') || 'newest';
  const currentPage = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const params = new URLSearchParams(queryString);
    params.set('limit', String(PAGE_SIZE));
    if (!params.has('page')) params.set('page', '1');

    apiFetch(`/books?${params.toString()}`, { signal: controller.signal })
      .then((result) => {
        setBooks(Array.isArray(result?.data?.books) ? result.data.books : []);
        setPagination(result?.data?.pagination || { page: currentPage, limit: PAGE_SIZE, total: 0, totalPages: 0 });
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message || 'We could not load the shelves. Please try again.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [queryString, reloadKey]);

  const categories = useMemo(() => [...new Set([...CURATED_CATEGORIES, ...books.map((book) => book.category).filter(Boolean)])], [books]);

  function updateParams(changes) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(changes)) {
        if (value === null || value === '') next.delete(key);
        else next.set(key, String(value));
      }
      return next;
    });
  }

  function changeCategory(nextCategory) {
    updateParams({ category: nextCategory === category ? null : nextCategory, page: null });
  }

  const heading = query ? `Results for “${query}”` : category ? `Books in ${category}` : 'On our shelves';

  return <main>
    {location.pathname === '/' && location.state?.authNotice && <div className="page-shell pt-4"><p role="status" className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-olive-dark">{location.state.authNotice}</p></div>}
    {showHero && <section className="page-shell pb-12 pt-10 sm:pb-16 sm:pt-16 lg:pt-20">
      <div className="grid items-center gap-8 md:grid-cols-[1.15fr_0.85fr] lg:gap-16">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">A little room for a good story</p>
          <h1 className="mt-4 max-w-2xl font-display text-4xl leading-[1.08] text-ink sm:text-6xl lg:text-7xl">Find the book you’ll carry with you.</h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted sm:text-lg">Browse thoughtful reads, meet new voices, and make a little space for your next favorite.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button as={Link} to="/books">Explore the shelves <ArrowRight size={16} /></Button>
            <Button as={Link} to="/books?sort=newest" variant="secondary">See what’s new</Button>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-md">
          <div className="absolute -left-3 top-8 h-[78%] w-[82%] rounded-2xl bg-[#EEE6DB]" />
          <div className="relative ml-auto flex aspect-[4/3] w-[88%] items-end overflow-hidden rounded-2xl border border-line bg-white p-6 sm:p-8">
            <div className="absolute right-8 top-7 h-24 w-20 rotate-6 rounded-sm bg-[#8B4513] shadow-sm sm:h-32 sm:w-24" />
            <div className="absolute right-24 top-12 h-24 w-20 -rotate-6 rounded-sm bg-[#B9A58D] shadow-sm sm:right-28 sm:top-14 sm:h-32 sm:w-24" />
            <div className="relative z-10 max-w-52"><p className="text-xs uppercase tracking-[0.16em] text-muted">Take your time</p><p className="mt-2 font-display text-2xl leading-tight text-ink sm:text-3xl">There’s always another good page.</p></div>
          </div>
          <span className="absolute -bottom-3 left-0 rounded-full border border-line bg-white px-4 py-2 text-xs text-muted">Chosen for curious readers</span>
        </div>
      </div>
    </section>}

    <section id="categories" className="scroll-mt-36 border-y border-line bg-white/70">
      <div className="page-shell py-5 sm:py-6">
        <div className="mb-3 flex items-center justify-between gap-3"><p className="text-xs font-semibold uppercase tracking-[0.17em] text-ink">Browse by mood</p><span className="hidden text-xs text-muted sm:inline">A shelf for every sort of day</span></div>
        <div role="group" aria-label="Book categories" className="scrollbar-none flex gap-2 overflow-x-auto pb-1">
          <button type="button" onClick={() => changeCategory('')} aria-pressed={!category} className={`shrink-0 rounded-full border px-4 py-2 text-sm transition ${!category ? 'border-accent bg-accent text-white' : 'border-line bg-white text-muted hover:border-accent hover:text-accent'}`}>All books</button>
          {categories.map((item) => <button key={item} type="button" onClick={() => changeCategory(item)} aria-pressed={category === item} className={`shrink-0 rounded-full border px-4 py-2 text-sm transition ${category === item ? 'border-accent bg-accent text-white' : 'border-line bg-white text-muted hover:border-accent hover:text-accent'}`}>{item}</button>)}
        </div>
      </div>
    </section>

    <section className="page-shell pt-10 sm:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">The bookshop</p><h2 className="mt-2 font-display text-3xl text-ink sm:text-4xl">{heading}</h2><p className="mt-2 text-sm text-muted">{loading ? 'Finding a few good reads…' : `${pagination.total} ${pagination.total === 1 ? 'book' : 'books'} to explore`}</p></div>
        <label className="flex items-center gap-2 text-sm text-muted">Sort by <span className="relative"><select value={sort} onChange={(event) => updateParams({ sort: event.target.value, page: null })} className="appearance-none rounded-full border border-line bg-white py-2.5 pl-3 pr-9 text-sm text-ink outline-none focus:border-accent">
          <option value="newest">Newest</option><option value="price_asc">Price: Low to High</option><option value="price_desc">Price: High to Low</option>
        </select><ArrowDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" /></span></label>
      </div>

      {error ? <div className="mt-8 rounded-xl border border-line bg-white px-6 py-10 text-center"><p className="text-sm text-muted">{error}</p><Button className="mt-4" onClick={() => setReloadKey((value) => value + 1)}>Try again</Button></div>
        : loading ? <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-10 xl:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <BookSkeleton key={index} />)}</div>
          : books.length ? <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-10 xl:grid-cols-4">{books.map((book) => <BookCard key={book.id} book={book} />)}</div>
            : <div className="mt-8 rounded-xl border border-line bg-white px-6 py-14 text-center"><Search size={22} className="mx-auto text-muted" /><h3 className="mt-3 font-display text-2xl text-ink">No books on this shelf yet</h3><p className="mt-2 text-sm text-muted">Try another search or clear your filters.</p><Button variant="secondary" className="mt-5" onClick={() => setSearchParams(new URLSearchParams())}>Clear filters</Button></div>}

      {!loading && !error && pagination.totalPages > 1 && <nav className="mt-10 flex items-center justify-center gap-4" aria-label="Book pages">
        <button type="button" disabled={currentPage <= 1} onClick={() => updateParams({ page: currentPage - 1 })} className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-4 py-2 text-sm text-ink transition hover:border-accent hover:text-accent disabled:opacity-40"><ChevronLeft size={16} />Previous</button>
        <span className="text-sm tabular-nums text-muted">Page {pagination.page} of {pagination.totalPages}</span>
        <button type="button" disabled={currentPage >= pagination.totalPages} onClick={() => updateParams({ page: currentPage + 1 })} className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-4 py-2 text-sm text-ink transition hover:border-accent hover:text-accent disabled:opacity-40">Next<ChevronRight size={16} /></button>
      </nav>}
    </section>
  </main>;
}
