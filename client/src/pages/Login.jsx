import { Link, useNavigate } from 'react-router-dom';
import { Input } from '../components/Input.jsx';
import { Button } from '../components/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useState } from 'react';

export default function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  async function handleSubmit(event) {
    event.preventDefault(); setError(''); setMessage(''); setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      await signIn({ email: form.get('email'), password: form.get('password') });
      navigate('/', { replace: true });
    }
    catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  return <main className="page-shell max-w-lg py-14"><p className="eyebrow">Welcome back</p><h1 className="mt-3 font-display text-4xl">Sign in</h1><form className="mt-8 grid gap-5 rounded-2xl border border-line bg-paper p-7" onSubmit={handleSubmit}><Input id="email" name="email" label="Email address" type="email" autoComplete="email" required /><Input id="password" name="password" label="Password" type="password" autoComplete="current-password" required />{error && <p role="alert" className="text-sm text-red-700">{error}</p>}{message && <p role="status" className="text-sm text-olive-dark">{message}</p>}<Button type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</Button><p className="text-center text-sm text-muted">New to the shop? <Link className="text-olive underline" to="/register">Create an account</Link></p></form></main>;
}
