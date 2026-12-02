import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Leaf, Lock, Mail, ShieldAlert } from 'lucide-react';
import { useAdmin } from '../AdminContext';
import '../admin.css';

export default function AdminLoginPage() {
  const { adminUser, authLoading, sessionExpiredMsg, login } = useAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!authLoading && adminUser?.role === 'admin') {
    return <Navigate to={location.state?.from || '/admin'} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your administrator email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate(location.state?.from || '/admin', { replace: true });
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="adm-auth-screen">
      <div className="adm-auth-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="adm-brand-link">
            <i><Leaf size={15} /></i>
            <span>FreshCart</span>
          </span>
          <span className="adm-brand-tag">Admin Portal</span>
        </div>

        <div>
          <h1>Sign in to Admin Console</h1>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: '#6c776b' }}>
            Restricted to authorized FreshCart store administrators.
          </p>
        </div>

        {(sessionExpiredMsg || error) && (
          <div className="adm-error-box" role="alert">
            <ShieldAlert size={18} />
            <div>
              <b>{error ? 'Authentication Failed' : 'Session Expired'}</b>
              <p>{error || sessionExpiredMsg}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
          <label className="adm-field">
            <span>Administrator Email</span>
            <div style={{ position: 'relative' }}>
              <input
                type="email"
                className="adm-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@company.com"
                autoComplete="email"
                style={{ paddingLeft: 34 }}
                required
              />
              <Mail size={15} style={{ position: 'absolute', left: 11, top: 11, color: '#6c776b' }} />
            </div>
          </label>

          <label className="adm-field">
            <span>Password</span>
            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                className="adm-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete="current-password"
                style={{ paddingLeft: 34, paddingRight: 36 }}
                required
              />
              <Lock size={15} style={{ position: 'absolute', left: 11, top: 11, color: '#6c776b' }} />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: 8,
                  top: 7,
                  width: 26,
                  height: 24,
                  display: 'grid',
                  placeItems: 'center',
                  color: '#6c776b',
                }}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>

          <button type="submit" className="adm-btn adm-btn--primary" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign In to Dashboard'}
          </button>
        </form>

        <div style={{ borderTop: '1px solid #e4e9e0', paddingTop: 12, display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#6c776b' }}>
          <Link to="/" style={{ fontWeight: 700, color: '#2e6b43' }}>Return to Storefront</Link>
          <span>Protected by JWT RBAC</span>
        </div>
      </div>
    </div>
  );
}

