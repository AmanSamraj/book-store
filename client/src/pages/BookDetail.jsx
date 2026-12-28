import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { useCart } from '../context/CartContext.jsx';

export default function BookDetail() {
  const { bookId } = useParams();
  const { addItem } = useCart();
  const book = { id: bookId, title: bookId?.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()), author: 'From the Chapter & Leaf collection', price: 499, color: '#B9BDA9' };
  return <main className="page-shell py-12"><Link to="/books" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={15} />All books</Link><section className="mt-8 grid items-center gap-10 md:grid-cols-2"><div className="flex aspect-square items-center justify-center rounded-3xl bg-[#E9E6D9] p-12" style={{ backgroundColor: book.color }}><div className="flex aspect-[2/3] max-h-96 w-2/3 items-center justify-center rounded bg-olive px-8 text-center font-display text-3xl text-paper shadow-2xl">{book.title}</div></div><div><p className="eyebrow">A good place to begin</p><h1 className="mt-3 font-display text-5xl">{book.title}</h1><p className="mt-3 text-muted">{book.author}</p><p className="mt-8 max-w-lg leading-7 text-muted">A thoughtful read for long afternoons and quiet mornings. This detail page is ready to be connected to your catalog and inventory service.</p><p className="mt-6 text-xl font-semibold">₹{book.price.toLocaleString('en-IN')}</p><Button className="mt-5" onClick={() => addItem(book)}>Add to bag</Button></div></section></main>;
}
