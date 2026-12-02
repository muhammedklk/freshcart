import React, { useMemo, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Boxes,
  ChevronRight,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FolderTree,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Plus,
  Settings,
  ShieldCheck,
  ShoppingBag,
  TicketPercent,
  Users,
  X,
} from 'lucide-react';
import { adminService } from '../services/adminService';
import { useAdmin } from './AdminContext';
import { AdminToast, EmptyPanel, ModalShell } from './components/AdminUI';
import './admin.css';

const NAV_GROUPS = [
  {
    label: 'Overview & Analytics',
    items: [
      { to: '/admin', end: true, label: 'Dashboard', icon: LayoutDashboard },
      { to: '/admin/reports', label: 'Analytics Reports', icon: BarChart3, perm: 'orders' },
    ],
  },
  {
    label: 'Catalog & Stock',
    items: [
      { to: '/admin/products', label: 'Products', icon: Package, perm: 'catalog' },
      { to: '/admin/categories', label: 'Categories', icon: FolderTree, perm: 'catalog' },
      { to: '/admin/brands', label: 'Brands', icon: Award, perm: 'catalog' },
      { to: '/admin/inventory', label: 'Inventory', icon: Boxes, perm: 'inventory' },
    ],
  },
  {
    label: 'Orders & Finance',
    items: [
      { to: '/admin/orders', label: 'Orders', icon: ShoppingBag, perm: 'orders' },
      { to: '/admin/customers', label: 'Customers', icon: Users, perm: 'customers' },
      { to: '/admin/payments', label: 'Payments & Refunds', icon: CreditCard, perm: 'finance' },
    ],
  },
  {
    label: 'Marketing & Governance',
    items: [
      { to: '/admin/coupons', label: 'Coupons', icon: TicketPercent, perm: 'marketing' },
      { to: '/admin/banners', label: 'Banners', icon: ImageIcon, perm: 'marketing' },
      { to: '/admin/reviews', label: 'Reviews', icon: MessageSquare, perm: 'catalog' },
      { to: '/admin/notifications', label: 'Alerts', icon: Bell, badgeKey: 'unreadAlerts' },
      { to: '/admin/admins', label: 'Admin Team', icon: ShieldCheck, perm: 'admins' },
      { to: '/admin/activity-logs', label: 'Activity Logs', icon: Activity, perm: 'admins' },
      { to: '/admin/settings', label: 'Store Settings', icon: Settings, perm: 'settings' },
    ],
  },
];

export function PermissionGate({ permission, children }) {
  const { hasPermission } = useAdmin();
  if (permission && !hasPermission(permission)) {
    return (
      <div className="adm-card">
        <EmptyPanel
          title="Permission Required"
          copy={`Your administrator profile does not include the "${permission}" permission module.`}
        />
      </div>
    );
  }
  return children;
}

export default function AdminLayout() {
  const { adminUser, authLoading, unreadAlerts, toast, notify, logout, hasPermission } = useAdmin();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwShow, setPwShow] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const location = useLocation();

  const openPasswordModal = () => {
    setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setPwError('');
    setPwShow(false);
    setPwOpen(true);
    setSidebarOpen(false);
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwError('');
    if (pwForm.newPassword.length < 8) {
      setPwError('New password must be at least 8 characters long.');
      return;
    }
    if (!(/[a-z]/.test(pwForm.newPassword) && /[A-Z]/.test(pwForm.newPassword) && /[\d\W]/.test(pwForm.newPassword))) {
      setPwError('Include uppercase, lowercase, and at least one number or symbol.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    if (pwForm.currentPassword === pwForm.newPassword) {
      setPwError('New password must be different from your current password.');
      return;
    }
    setPwSaving(true);
    try {
      await adminService.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwOpen(false);
      notify('Administrator password updated cleanly. Older sessions revoked.');
    } catch (err) {
      setPwError(err?.message || 'Unable to update password.');
    } finally {
      setPwSaving(false);
    }
  };

  const currentPageLabel = useMemo(() => {
    for (const group of NAV_GROUPS) {
      for (const item of group.items) {
        if (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)) {
          return item.label;
        }
      }
    }
    return 'Console';
  }, [location.pathname]);

  if (authLoading) {
    return (
      <div className="adm-auth-screen">
        <div className="adm-auth-card" style={{ textAlign: 'center' }}>
          <p style={{ margin: 0, fontWeight: 700, color: '#2e6b43' }}>Verifying administrator session…</p>
        </div>
      </div>
    );
  }

  if (!adminUser || adminUser.role !== 'admin') {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  const initials = (adminUser.name || 'A')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="adm-shell">
      <div
        className={`adm-scrim ${sidebarOpen ? 'is-open' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden={!sidebarOpen}
      />

      <aside className={`adm-sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="Admin navigation">
        <div className="adm-sidebar__brand">
          <Link to="/admin" className="adm-brand-link" onClick={() => setSidebarOpen(false)}>
            <i><Leaf size={15} /></i>
            <span>FreshCart</span>
          </Link>
          <span className="adm-brand-tag">Admin</span>
          <button
            type="button"
            className="adm-icon-btn adm-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="adm-sidebar__nav">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => !item.perm || hasPermission(item.perm));
            if (!visibleItems.length) return null;
            return (
              <div key={group.label}>
                <div className="adm-nav-group__label">{group.label}</div>
                <div className="adm-nav-group">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const badgeVal = item.badgeKey === 'unreadAlerts' ? unreadAlerts : 0;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        onClick={() => setSidebarOpen(false)}
                        className={({ isActive }) => `adm-nav-link ${isActive ? 'is-active' : ''}`}
                      >
                        <Icon size={16} />
                        <span>{item.label}</span>
                        {badgeVal > 0 && <span className="adm-nav-badge">{badgeVal}</span>}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="adm-sidebar__foot">
          <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={openPasswordModal}>
            <KeyRound size={14} /> Change Password
          </button>
          <Link to="/" className="adm-btn adm-btn--ghost adm-btn--sm" target="_blank" rel="noreferrer">
            <ExternalLink size={14} /> View Storefront
          </Link>
          <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={logout}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="adm-main">
        <header className="adm-topbar">
          <div className="adm-topbar__left">
            <button
              type="button"
              className="adm-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <div className="adm-crumbs" aria-label="Breadcrumb">
              <Link to="/admin">Admin</Link>
              <ChevronRight size={13} />
              <b>{currentPageLabel}</b>
            </div>
          </div>

          <div className="adm-topbar__right">
            {hasPermission('catalog') && (
              <Link to="/admin/products?create=1" className="adm-btn adm-btn--primary adm-btn--sm">
                <Plus size={14} /> Add Product
              </Link>
            )}
            <Link to="/admin/notifications" className="adm-bell" aria-label="Admin notifications">
              <Bell size={17} />
              {unreadAlerts > 0 && <span>{unreadAlerts > 99 ? '99+' : unreadAlerts}</span>}
            </Link>
            <div className="adm-user-pill">
              <i>{initials}</i>
              <div>
                <b>{adminUser.name}</b>
                <small>{adminUser.email}</small>
              </div>
            </div>
          </div>
        </header>

        <main className="adm-content">
          <Outlet />
        </main>
      </div>

      <ModalShell
        open={pwOpen}
        title="Change Administrator Password"
        subtitle="Updating your password hashes it with bcrypt and invalidates older sessions."
        onClose={() => !pwSaving && setPwOpen(false)}
      >
        <form onSubmit={handlePasswordChange} style={{ display: 'grid', gap: 12 }}>
          {pwError && (
            <div className="adm-error-box" role="alert">
              <div>
                <b>Validation Error</b>
                <p>{pwError}</p>
              </div>
            </div>
          )}
          <label className="adm-field">
            <span>Current Password *</span>
            <input
              type={pwShow ? 'text' : 'password'}
              className="adm-input"
              required
              autoComplete="current-password"
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
            />
          </label>
          <label className="adm-field">
            <span>New Password *</span>
            <input
              type={pwShow ? 'text' : 'password'}
              className="adm-input"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Min 8 chars, upper, lower & number/symbol"
              value={pwForm.newPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
            />
          </label>
          <label className="adm-field">
            <span>Confirm New Password *</span>
            <input
              type={pwShow ? 'text' : 'password'}
              className="adm-input"
              required
              minLength={8}
              autoComplete="new-password"
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
            />
          </label>
          <label className="adm-check">
            <input type="checkbox" checked={pwShow} onChange={(e) => setPwShow(e.target.checked)} />
            <span>{pwShow ? <EyeOff size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} /> : <Eye size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />} Show passwords</span>
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="adm-btn adm-btn--ghost" disabled={pwSaving} onClick={() => setPwOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="adm-btn adm-btn--primary" disabled={pwSaving}>
              {pwSaving ? 'Updating…' : 'Update Password'}
            </button>
          </div>
        </form>
      </ModalShell>

      <AdminToast toast={toast} />
    </div>
  );
}

