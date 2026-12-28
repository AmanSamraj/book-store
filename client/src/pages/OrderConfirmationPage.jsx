import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Check, Clock3, RefreshCw } from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../services/api.js';

export default function OrderConfirmationPage() {
  const { orderId } = useParams();
  const [searchParams] = useSearchParams();
  const { session } = useAuth();
  const [order, setOrder] = useState(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');

  const checkOrder = useCallback(async () => {
    if (!session?.access_token) return;
    setChecking(true);
    setError('');
    try {
      const result = await apiFetch(`/orders/${encodeURIComponent(orderId)}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      setOrder(result?.data || null);
    } catch (requestError) {
      setError(requestError.message || 'We could not check this order yet.');
    } finally {
      setChecking(false);
    }
  }, [orderId, session?.access_token]);

  useEffect(() => { checkOrder(); }, [checkOrder]);

  const paid = ['paid', 'shipped', 'delivered'].includes(order?.status);
  const verifying = searchParams.get('status') === 'verifying';

  return <main className="page-shell max-w-2xl py-16 sm:py-24">
    <div className="rounded-2xl border border-line bg-white px-6 py-10 text-center sm:px-12">
      <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${paid ? 'bg-[#EDF3E8] text-[#4F6841]' : 'bg-[#F5EFE8] text-accent'}`}>
        {paid ? <Check size={25} /> : <Clock3 size={25} />}
      </div>
      <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-accent">Order {orderId.slice(0, 8)}</p>
      <h1 className="mt-2 font-display text-3xl text-ink sm:text-4xl">{paid ? 'Your order is confirmed.' : 'We’re checking your payment.'}</h1>
      <p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-muted">
        {paid
          ? 'Your payment has been verified and your books are in the queue. We’ll send an email confirmation when available.'
          : verifying
            ? 'Razorpay has returned you to the shop. Our server is syncing the final payment confirmation securely; this can take a short moment.'
            : 'Payment confirmation is handled securely by our server. Check again in a moment if you just completed checkout.'}
      </p>
      {order && <p className="mt-4 text-sm text-muted">Order status: <span className="font-medium text-ink">{order.status.replaceAll('_', ' ')}</span></p>}
      {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
      {!paid && <Button variant="secondary" onClick={checkOrder} disabled={checking} className="mt-6"><RefreshCw size={15} className={checking ? 'animate-spin' : ''} />{checking ? 'Checking…' : 'Check confirmation'}</Button>}
      <div className="mt-5"><Link to="/books" className="text-sm text-accent hover:underline">Return to the shelves</Link></div>
    </div>
  </main>;
}
