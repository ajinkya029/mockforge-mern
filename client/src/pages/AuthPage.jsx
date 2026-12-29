import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { Notice } from '../components/ui';

const LINES = [
  { method: 'GET', path: '/users', status: 200, ms: 84 },
  { method: 'POST', path: '/orders', status: 201, ms: 212 },
  { method: 'GET', path: '/users/:id', status: 404, ms: 41 },
  { method: 'POST', path: '/payments', status: 503, ms: 902 },
];

export default function AuthPage({ mode }) {
  const isLogin = mode === 'login';
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <section className="auth-hero">
        <div className="auth-hero-inner">
          <h1>Mock the API you are building. Get told when reality disagrees.</h1>
          <p className="lede">
            Serve realistic responses from a public URL, watch every call stream in, and catch schema drift the moment
            a real payload stops matching your contract.
          </p>

          <div className="ticker" aria-hidden="true">
            {LINES.map((l, i) => (
              <div className="ticker-row" key={i} style={{ animationDelay: `${i * 0.4}s` }}>
                <span className={`method m-${l.method.toLowerCase()}`}>{l.method}</span>
                <code>{l.path}</code>
                <span className={`status ${l.status >= 500 ? 'bad' : l.status >= 400 ? 'warn' : 'ok'}`}>{l.status}</span>
                <small>{l.ms}ms</small>
              </div>
            ))}
          </div>

          <ul className="points">
            <li>Templated responses with path params, query, and generated IDs</li>
            <li>Chaos mode, latency injection, and one-click response switching</li>
            <li>Drift reports that name the exact JSON path that changed</li>
          </ul>
        </div>
      </section>

      <section className="auth-form-wrap">
        <form className="auth-form card" onSubmit={submit}>
          <h2>{isLogin ? 'Welcome back' : 'Create your account'}</h2>
          <p className="muted">{isLogin ? 'Sign in to open your projects.' : 'Free to start. Takes about 20 seconds.'}</p>

          {error && <Notice kind="error">{error}</Notice>}

          {!isLogin && (
            <label>
              Name
              <input value={form.name} onChange={set('name')} placeholder="Ada Lovelace" required autoComplete="name" />
            </label>
          )}
          <label>
            Email
            <input type="email" value={form.email} onChange={set('email')} placeholder="you@company.dev" required autoComplete="email" />
          </label>
          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={set('password')}
              placeholder={isLogin ? '••••••••' : 'At least 8 characters'}
              required
              minLength={isLogin ? undefined : 8}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
            />
          </label>

          <button className="btn primary block" disabled={busy}>
            {busy ? 'Working…' : isLogin ? 'Sign in' : 'Create account'}
          </button>

          {isLogin && (
            <button
              type="button"
              className="btn ghost block"
              onClick={() => setForm({ ...form, email: 'demo@mockforge.dev', password: 'demo1234' })}
            >
              Fill in the demo account
            </button>
          )}

          <p className="muted center">
            {isLogin ? 'New here?' : 'Already have an account?'}{' '}
            <Link to={isLogin ? '/register' : '/login'}>{isLogin ? 'Create an account' : 'Sign in'}</Link>
          </p>
        </form>
      </section>
    </div>
  );
}
