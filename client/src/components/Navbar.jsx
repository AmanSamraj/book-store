import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, ChevronDown, Search, ShoppingBag, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';

const dashboardByRole = { customer: '/dashboard', seller: '/seller', owner: '/owner' };

export function Navbar() {
  const { count } = useCart();
  const { user, profile, signOut } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryParam = searchParams.get('q') || '';
  const [searchValue, setSearchValue] = useState(queryParam);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => setSearchValue(queryParam), [queryParam]);
  useEffect(() => {
    if (searchValue.trim() === queryParam) return undefined;
    const timeout = window.setTimeout(() => {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        if (searchValue.trim()) next.set('q', searchValue.trim());
        else next.delete('q');
        next.delete('page');
        return next;
      }, { replace: true });
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [searchValue, queryParam, setSearchParams]);

  const linkClass = ({ isActive }) => `text-sm transition-colors hover:text-accent ${isActive ? 'font-semibold text-accent' : 'text-muted'}`;
  const submitSearch = (event) => {
    event.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (searchValue.trim()) next.set('q', searchValue.trim());
    else next.delete('q');
    next.delete('page');
    const query = next.toString();
    navigate(`/books${query ? `?${query}` : ''}`);
  };

  async function handleSignOut() {
    setSigningOut(true);
    try { await signOut(); navigate('/'); }
    catch (error) { console.error('Could not sign out:', error); }
    finally { setSigningOut(false); }
  }

  return <header className="sticky top-0 z-40 border-b border-line bg-cream/95 backdrop-blur">
    <div className="page-shell">
      <div className="grid min-h-[76px] grid-cols-[1fr_auto] items-center gap-x-5 gap-y-3 py-3 md:grid-cols-[1fr_minmax(220px,440px)_1fr] md:py-0">
        <Link to="/" className="flex w-fit items-center gap-2.5 font-display text-lg text-ink sm:text-xl" aria-label="Chapter and Leaf home">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-white"><BookOpen size={18} strokeWidth={1.8} /></span>
          <span>Chapter &amp; Leaf</span>
        </Link>

        <form onSubmit={submitSearch} role="search" className="order-3 col-span-2 md:order-none md:col-span-1">
          <label className="flex h-11 items-center gap-2.5 rounded-full border border-line bg-white px-4 text-muted transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/10">
            <Search size={17} aria-hidden="true" />
            <input
              aria-label="Search books"
              type="search"
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
              placeholder="Search books, authors…"
              maxLength={100}
              className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted/75"
            />
            <button type="submit" className="sr-only">Search</button>
          </label>
        </form>

        <div className="flex items-center justify-end gap-4 sm:gap-5">
          <nav className="hidden items-center gap-5 lg:flex" aria-label="Main navigation">
            <NavLink to="/books" className={linkClass}>Books</NavLink>
            <Link to="/#categories" className="text-sm text-muted transition-colors hover:text-accent">Categories</Link>
            {profile?.role === 'seller' && <Link to="/seller#list-your-books" className="text-sm font-medium text-accent transition-colors hover:text-ink">List Your Books</Link>}
          </nav>
          <Link to="/cart" aria-label={`Cart, ${count} items`} className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink transition hover:bg-white hover:text-accent">
            <ShoppingBag size={19} strokeWidth={1.8} />
            {count > 0 && <span className="absolute -right-1 -top-1 flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">{count}</span>}
          </Link>
          {user ? <details className="group relative">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-full py-2 text-sm text-ink hover:text-accent [&::-webkit-details-marker]:hidden">
              <UserRound size={18} /><span className="hidden max-w-24 truncate sm:inline">{profile?.full_name || 'Account'}</span><ChevronDown size={14} className="text-muted transition group-open:rotate-180" />
            </summary>
            <div className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-line bg-white p-2 shadow-lg">
              {dashboardByRole[profile?.role] && <Link to={dashboardByRole[profile.role]} className="block rounded-lg px-3 py-2.5 text-sm text-ink hover:bg-cream">My {profile.role === 'owner' ? 'owner' : profile.role} dashboard</Link>}
              {profile?.role === 'seller' && <Link to="/seller#list-your-books" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-accent hover:bg-cream">List Your Books</Link>}
              <p className="truncate border-t border-line px-3 pt-2.5 text-xs text-muted">{user.email}</p>
              <button type="button" disabled={signingOut} onClick={handleSignOut} className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-muted hover:bg-cream hover:text-ink">{signingOut ? 'Signing out…' : 'Sign out'}</button>
            </div>
          </details> : <Link to="/login" className="hidden items-center gap-1.5 text-sm text-muted hover:text-accent sm:flex"><UserRound size={17} />Sign in</Link>}
          {!user && <Link to="/login" aria-label="Sign in" className="flex h-10 w-10 items-center justify-center rounded-full text-ink hover:bg-white hover:text-accent sm:hidden"><UserRound size={18} /></Link>}
        </div>
      </div>
      <nav className="flex items-center gap-5 border-t border-line/70 py-2.5 lg:hidden" aria-label="Mobile navigation">
        <NavLink to="/books" className={linkClass}>Books</NavLink>
        <Link to="/#categories" className={`text-sm transition-colors hover:text-accent ${location.hash === '#categories' ? 'font-semibold text-accent' : 'text-muted'}`}>Categories</Link>
        {profile?.role === 'seller' && <Link to="/seller#list-your-books" className="text-sm font-medium text-accent">List Your Books</Link>}
      </nav>
    </div>
  </header>;
}
