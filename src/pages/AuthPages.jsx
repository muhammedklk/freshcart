import React, { useState } from 'react';
import { ArrowRight, KeyRound, ShieldAlert, UserCheck, UserPlus } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { API_CONFIG } from '../config/api';
import { authService } from '../services';
import { useStore } from '../context/StoreContext';
import { Breadcrumb, PageMotion } from '../components/UI';
import { usePageMeta } from '../hooks/usePageMeta';

export function LoginPage() {
  const { login, user } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/account';
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  usePageMeta('Sign In', 'Sign in to your FreshCart account.');

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      await login(form);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Could not sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageMotion>
      <div className="shell page-top auth-page">
        <Breadcrumb items={[{ label: 'Sign in' }]} />
        <div className="auth-card">
          <span className="auth-icon"><UserCheck size={24} /></span>
          <p className="eyebrow">Welcome back</p>
          <h1>Sign in to FreshCart</h1>
          <p className="auth-lead">Access your saved addresses, profile, and order history.</p>
          {API_CONFIG.useMock && (
            <div className="auth-notice">
              <ShieldAlert size={16} />
              <span>Frontend demo authentication only (stored locally in your browser until backend auth is connected).</span>
            </div>
          )}
          {user && (
            <div className="auth-signed-banner">
              <span>Currently signed in as <b>{user.name}</b> ({user.email}).</span>
              <Link to="/account" className="text-button">Go to account <ArrowRight size={15} /></Link>
            </div>
          )}
          <form onSubmit={submit} className="auth-form">
            <label>
              <span>Email address</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
              />
            </label>
            <label>
              <span>Password</span>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="At least 6 characters"
              />
            </label>
            {error && <p className="auth-error">{error}</p>}
            <div className="auth-links-row">
              <Link to="/forgot-password">Forgot password?</Link>
              <Link to="/register">Create account</Link>
            </div>
            <button type="submit" className="btn-primary btn-primary--block" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} />
            </button>
          </form>
        </div>
      </div>
    </PageMotion>
  );
}

export function RegisterPage() {
  const { register } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/account';
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  usePageMeta('Create Account', 'Create your FreshCart account.');

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!form.name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.phone && !/^\d{10}$/.test(form.phone.replace(/\D/g, ''))) {
      setError('Phone number must be 10 digits.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await register(form);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageMotion>
      <div className="shell page-top auth-page">
        <Breadcrumb items={[{ label: 'Register' }]} />
        <div className="auth-card">
          <span className="auth-icon"><UserPlus size={24} /></span>
          <p className="eyebrow">Join FreshCart</p>
          <h1>Create your account</h1>
          <p className="auth-lead">Save addresses and review your orders anytime.</p>
          {API_CONFIG.useMock && (
            <div className="auth-notice">
              <ShieldAlert size={16} />
              <span>Demo registration only — credentials are stored locally in this browser for testing.</span>
            </div>
          )}
          <form onSubmit={submit} className="auth-form">
            <label>
              <span>Full name</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your full name" />
            </label>
            <label>
              <span>Email address</span>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
            </label>
            <label>
              <span>Phone number <i>(optional)</i></span>
              <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="10-digit mobile number" />
            </label>
            <label>
              <span>Password</span>
              <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 6 characters" />
            </label>
            <label>
              <span>Confirm password</span>
              <input type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} placeholder="Repeat password" />
            </label>
            {error && <p className="auth-error">{error}</p>}
            <div className="auth-links-row">
              <span>Already have an account?</span>
              <Link to="/login">Sign in</Link>
            </div>
            <button type="submit" className="btn-primary btn-primary--block" disabled={loading}>
              {loading ? 'Creating account…' : 'Create demo account'} <ArrowRight size={17} />
            </button>
          </form>
        </div>
      </div>
    </PageMotion>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  usePageMeta('Forgot Password', 'Reset your FreshCart demo account password.');

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSent('');
    try {
      const res = await authService.forgotPassword({ email });
      setSent(res.message);
      setEmail('');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <PageMotion>
      <div className="shell page-top auth-page">
        <Breadcrumb items={[{ label: 'Sign in', to: '/login' }, { label: 'Forgot password' }]} />
        <div className="auth-card">
          <span className="auth-icon"><KeyRound size={24} /></span>
          <p className="eyebrow">Account recovery</p>
          <h1>Forgot your password?</h1>
          <p className="auth-lead">Enter your email address and we’ll simulate password reset instructions.</p>
          <form onSubmit={submit} className="auth-form">
            <label>
              <span>Email address</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </label>
            {error && <p className="auth-error">{error}</p>}
            {sent && <p className="form-success">{sent}</p>}
            <div className="auth-links-row">
              <Link to="/login">Back to sign in</Link>
              <Link to="/register">Create account</Link>
            </div>
            <button type="submit" className="btn-primary btn-primary--block">
              Send reset link <ArrowRight size={17} />
            </button>
          </form>
        </div>
      </div>
    </PageMotion>
  );
}

