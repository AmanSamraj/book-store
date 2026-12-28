import { Link, useNavigate } from 'react-router-dom';
import { Input } from '../components/Input.jsx';
import { Button } from '../components/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useState } from 'react';

export default function Register() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function handleSubmit(event) {
    event.preventDefault(); setError(''); setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      const result = await signUp({ email: form.get('email'),
                     password: form.get('password'),
                      fullName: form.get('name'),
                       role: form.get('role') });

      navigate('/', {
        replace: true,
        state: {
          authNotice: result.session
            ? 'Your account is ready. Welcome to the bookstore.'
            : 'Your account was created. Check your email to confirm it; the confirmation link returns you here.',
        },
      });
    } catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  return <main className="page-shell max-w-lg py-14">
    <p className="eyebrow">A shelf of your own</p>
  <h1 className="mt-3 font-display text-4xl">Create account</h1>
  <form className="mt-8 grid gap-5 rounded-2xl border border-line bg-paper p-7" onSubmit={handleSubmit}>
    <Input id="name" name="name" label="Your name" autoComplete="name" required />
    <Input id="email" name="email" label="Email address" type="email" autoComplete="email" required />
    <Input id="password" name="password" label="Password" type="password" autoComplete="new-password" minLength={8} required />
    <label className="block text-sm font-medium text-ink" htmlFor="role">Account type
      <select id="role" name="role" className="mt-2 block w-full rounded-xl border border-line bg-paper px-4 py-3" defaultValue="customer">
        <option value="customer">Customer</option>
        <option value="seller">Seller</option>
        </select></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <Button type="submit" disabled={pending}>{pending ? 'Creating account…' : 'Create account'}</Button>
        <p className="text-center text-sm text-muted">Already a member?
          <Link className="text-olive underline" to="/login">Sign in</Link>
          </p></form></main>;
}
