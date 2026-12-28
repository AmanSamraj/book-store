import { Link } from 'react-router-dom';
import { Button } from '../components/Button.jsx';
import { useCart } from '../context/CartContext.jsx';

export default function Cart() {
  const { items, removeItem } = useCart();
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return <main className="page-shell py-14"><p className="eyebrow">Your next chapter</p><h1 className="mt-3 font-display text-4xl">Shopping bag</h1>{items.length === 0 ? <div className="mt-8 rounded-2xl border border-line bg-paper p-8 text-muted">Your bag is waiting for a good book. <Link to="/books" className="text-olive underline">Browse the shelves</Link>.</div> : <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">{<ul className="divide-y divide-line rounded-2xl border border-line bg-paper px-6">{items.map((item) => <li key={item.id} className="flex items-center justify-between gap-4 py-5"><div><h2 className="font-display text-xl">{item.title}</h2><p className="mt-1 text-sm text-muted">Qty {item.quantity} · ₹{item.price.toLocaleString('en-IN')} each</p></div><button className="text-sm text-muted underline" onClick={() => removeItem(item.id)}>Remove</button></li>)}</ul>}<aside className="h-fit rounded-2xl border border-line bg-paper p-6"><p className="flex justify-between font-semibold"><span>Subtotal</span><span>₹{total.toLocaleString('en-IN')}</span></p><Button as={Link} to="/checkout" className="mt-5 w-full">Continue to checkout</Button></aside></div>}</main>;
}
