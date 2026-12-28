import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { Input } from '../components/Input.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { apiFetch } from '../services/api.js';
import { loadRazorpay } from '../utils/loadRazorpay.js';

const inr = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const initialShipping = { name: '', phone: '', line1: '', city: '', state: '', pincode: '' };

export default function CheckoutPage() {
  const { items, clear } = useCart();
  const { user, profile, session } = useAuth();
  const navigate = useNavigate();
  const [shipping, setShipping] = useState(initialShipping);
  const [shippingFee, setShippingFee] = useState(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [configError, setConfigError] = useState('');
  const [configAttempt, setConfigAttempt] = useState(0);
  const [paymentError, setPaymentError] = useState('');
  const [paymentMessage, setPaymentMessage] = useState('');
  const [paying, setPaying] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  useEffect(() => {
    setShipping((current) => ({
      ...current,
      name: current.name || profile?.full_name || '',
      phone: current.phone || profile?.phone || '',
    }));
  }, [profile?.full_name, profile?.phone]);

  useEffect(() => {
    let active = true;
    setConfigLoading(true);
    setConfigError('');
    apiFetch('/checkout-config')
      .then(({ data }) => { if (active) setShippingFee(Number(data?.shipping_fee ?? 0)); })
      .catch((error) => { if (active) setConfigError(error.message || 'Checkout settings could not be loaded.'); })
      .finally(() => { if (active) setConfigLoading(false); });
    return () => { active = false; };
  }, [configAttempt]);

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0), [items]);
  const displayItems = confirmedOrder?.order_items?.length
    ? confirmedOrder.order_items.map((item) => ({ id: item.book_id, title: item.title_snapshot, quantity: item.quantity, price: item.price_snapshot }))
    : items;
  const activeShippingFee = confirmedOrder ? Number(confirmedOrder.shipping_fee) : (shippingFee ?? 0);
  const activeSubtotal = confirmedOrder ? Number(confirmedOrder.subtotal) : subtotal;
  const total = confirmedOrder ? Number(confirmedOrder.total_amount) : subtotal + activeShippingFee;
  const phoneValid = /^[+0-9()\s-]{7,20}$/.test(shipping.phone.trim());
  const pincodeValid = /^[a-zA-Z0-9\s-]{3,20}$/.test(shipping.pincode.trim());
  const shippingValid = Object.entries(shipping).every(([key, value]) => key === 'phone' ? phoneValid : key === 'pincode' ? pincodeValid : value.trim().length > 0);
  const canPay = items.length > 0 && shippingValid && !configLoading && !configError && !paying;

  function updateShipping(event) {
    const { name, value } = event.target;
    setShipping((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setPaymentError('');
    setPaymentMessage('');
    if (!event.currentTarget.reportValidity() || !shippingValid || !items.length) return;
    if (!session?.access_token) {
      setPaymentError('Your sign-in session has expired. Sign in again to continue.');
      return;
    }
    setPaying(true);
    try {
      const scriptReady = await loadRazorpay();
      if (!scriptReady) throw new Error('Razorpay Checkout could not load. Check your connection and try again.');

      let order = confirmedOrder;
      if (!order?.id) {
        const orderResult = await apiFetch('/orders', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({
            items: items.map((item) => ({ book_id: item.id, quantity: item.quantity })),
            shipping_address: shipping,
          }),
        });
        order = orderResult?.data?.order;
        if (!order?.id) throw new Error('The order service did not return an order. Please try again.');
        setConfirmedOrder({ ...order, order_items: orderResult.data.order_items || [] });
      }

      const paymentResult = await apiFetch(`/orders/${encodeURIComponent(order.id)}/create-payment`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({}),
      });
      const payment = paymentResult?.data;
      if (!payment?.razorpay_order_id || !payment?.key_id || !payment?.amount) {
        throw new Error('Razorpay did not return the payment details. Please try again.');
      }

      const checkout = new window.Razorpay({
        key: payment.key_id,
        amount: payment.amount,
        currency: payment.currency || 'INR',
        name: 'Chapter & Leaf',
        description: `Order ${order.id}`,
        order_id: payment.razorpay_order_id,
        prefill: {
          name: shipping.name,
          email: user?.email || profile?.email || '',
          contact: shipping.phone,
        },
        notes: { bookstore_order_id: order.id },
        theme: { color: '#8B4513' },
        modal: {
          ondismiss: () => {
            setPaying(false);
            setPaymentMessage('Checkout was closed. Your order is still pending; you can try payment again.');
          },
        },
        handler: () => {
          clear();
          navigate(`/orders/${order.id}?status=verifying`);
        },
      });
      checkout.on('payment.failed', (response) => {
        setPaying(false);
        setPaymentError(response?.error?.description || 'Payment was not completed. Your order remains pending.');
      });
      checkout.open();
      setPaying(false);
      setPaymentMessage('Razorpay Checkout is open.');
    } catch (error) {
      setPaymentError(error.message || 'We could not start checkout. Please try again.');
      setPaying(false);
    }
  }

  if (!items.length) return <main className="page-shell max-w-3xl py-16 text-center sm:py-24">
    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">A good book is still waiting</p>
    <h1 className="mt-3 font-display text-4xl text-ink">Your cart is empty.</h1>
    <p className="mt-3 text-sm text-muted">Find a story for the journey home.</p>
    <Button as={Link} to="/books" className="mt-6">Browse the shelves</Button>
  </main>;

  return <main className="page-shell py-9 sm:py-14">
    <Link to="/cart" className="inline-flex items-center gap-2 text-sm text-muted hover:text-accent"><ArrowLeft size={15} />Back to cart</Link>
    <div className="mt-5"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">A few details, then your next chapter</p><h1 className="mt-2 font-display text-4xl text-ink sm:text-5xl">Checkout</h1></div>

    <form onSubmit={handleSubmit} className="mt-8 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(300px,390px)] lg:gap-10">
      <section className="rounded-2xl border border-line bg-white p-5 sm:p-8">
        <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Step 1</p><h2 className="mt-1 font-display text-2xl text-ink">Delivery details</h2></div><span className="flex items-center gap-1.5 text-xs text-muted"><LockKeyhole size={13} />Secure checkout</span></div>
        <div className="mt-7 grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2"><Input id="shipping-name" name="name" label="Full name" autoComplete="name" value={shipping.name} onChange={updateShipping} required maxLength={200} /></div>
          <Input id="shipping-phone" name="phone" label="Phone" type="tel" autoComplete="tel" value={shipping.phone} onChange={updateShipping} required minLength={7} maxLength={20} pattern="[+0-9() -]{7,20}" title="Enter 7–20 digits, spaces, or + ( ) - characters." />
          <Input id="shipping-pincode" name="pincode" label="Pincode" autoComplete="postal-code" value={shipping.pincode} onChange={updateShipping} required minLength={3} maxLength={20} pattern="[A-Za-z0-9 -]{3,20}" />
          <div className="sm:col-span-2"><Input id="shipping-line1" name="line1" label="Street address" autoComplete="street-address" value={shipping.line1} onChange={updateShipping} required maxLength={500} /></div>
          <Input id="shipping-city" name="city" label="City" autoComplete="address-level2" value={shipping.city} onChange={updateShipping} required maxLength={120} />
          <Input id="shipping-state" name="state" label="State" autoComplete="address-level1" value={shipping.state} onChange={updateShipping} required maxLength={120} />
        </div>
        {!shippingValid && <p className="mt-4 text-xs text-muted">Complete each delivery field with a valid phone number and pincode to continue.</p>}
      </section>

      <aside className="rounded-2xl border border-line bg-white p-5 sm:p-7 lg:sticky lg:top-36">
        <h2 className="font-display text-2xl text-ink">Your books</h2>
        <ul className="mt-5 max-h-72 divide-y divide-line overflow-y-auto">
          {displayItems.map((item) => <li key={item.id} className="flex gap-3 py-4 first:pt-0">
            <div className="flex h-[68px] w-12 shrink-0 items-center justify-center overflow-hidden rounded bg-[#F0EBE5] text-center font-display text-[9px] leading-tight text-ink">
              {item.cover_url ? <img src={item.cover_url} alt="" className="h-full w-full object-cover" /> : <span className="line-clamp-two px-1">{item.title}</span>}
            </div>
            <div className="min-w-0 flex-1"><p className="line-clamp-two font-medium text-ink">{item.title}</p><p className="mt-1 text-xs text-muted">Qty {item.quantity}</p></div>
            <p className="shrink-0 text-sm tabular-nums text-ink">{inr(Number(item.price || 0) * item.quantity)}</p>
          </li>)}
        </ul>
        <div className="mt-2 space-y-3 border-t border-line pt-4 text-sm">
          <p className="flex justify-between gap-4 text-muted"><span>Subtotal</span><span className="tabular-nums text-ink">{inr(activeSubtotal)}</span></p>
          <p className="flex justify-between gap-4 text-muted"><span>Shipping</span><span className="tabular-nums text-ink">{configLoading ? 'Calculating…' : inr(activeShippingFee)}</span></p>
          <p className="flex justify-between gap-4 border-t border-line pt-3 text-base font-semibold text-ink"><span>Total</span><span className="tabular-nums">{inr(total)}</span></p>
        </div>
        {configError && <div className="mt-4"><p role="alert" className="text-sm text-red-700">{configError}</p><button type="button" onClick={() => setConfigAttempt((value) => value + 1)} className="mt-2 text-xs font-medium text-accent underline">Retry checkout settings</button></div>}
        {paymentError && <p role="alert" className="mt-4 rounded-lg bg-[#FBF1ED] p-3 text-sm text-[#8B3A20]">{paymentError}</p>}
        {paymentMessage && !paymentError && <p role="status" className="mt-4 text-sm text-muted">{paymentMessage}</p>}
        <Button type="submit" disabled={!canPay} className="mt-5 w-full">{paying ? 'Preparing secure payment…' : `Pay Now · ${inr(total)}`}</Button>
        <p className="mt-3 text-center text-[11px] leading-5 text-muted">Payment is processed securely by Razorpay. Final order confirmation arrives after our server verifies payment.</p>
      </aside>
    </form>
  </main>;
}
