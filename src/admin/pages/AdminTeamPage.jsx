import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, ShieldCheck } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import {
  EmptyPanel,
  ErrorPanel,
  ModalShell,
  StatusBadge,
  TableSkeleton,
  formatAdminDate,
} from '../components/AdminUI';

const PERMISSION_MODULES = [
  { id: 'all', label: 'All Permissions (Super Admin)' },
  { id: 'catalog', label: 'Catalog (Products, Categories, Brands, Reviews)' },
  { id: 'inventory', label: 'Inventory & Stock Ledger' },
  { id: 'orders', label: 'Orders, Returns & Reports' },
  { id: 'customers', label: 'Customer Accounts' },
  { id: 'marketing', label: 'Coupons & Banners' },
  { id: 'finance', label: 'Payments & Refunds' },
  { id: 'settings', label: 'Store Settings & Media Cleanup' },
  { id: 'admins', label: 'Admin Team & Activity Logs' },
];

const EMPTY_ADMIN = {
  id: '',
  name: '',
  email: '',
  phone: '',
  password: '',
  permissions: ['catalog', 'orders'],
  status: 'active',
};

export default function AdminTeamPage() {
  const { adminUser, notify } = useAdmin();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_ADMIN);
  const [saving, setSaving] = useState(false);

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.listAdmins();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err?.message || 'Unable to fetch administrator accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  const openCreate = () => {
    setForm(EMPTY_ADMIN);
    setFormOpen(true);
  };

  const openEdit = (adm) => {
    setForm({
      id: adm.id || adm._id,
      name: adm.name || '',
      email: adm.email || '',
      phone: adm.phone || '',
      password: '',
      permissions: adm.permissions?.length ? [...adm.permissions] : ['all'],
      status: adm.status || 'active',
    });
    setFormOpen(true);
  };

  const isEditingSelf = Boolean(form.id && adminUser && (adminUser.id === form.id || adminUser._id === form.id));

  const togglePermission = (perm) => {
    setForm((prev) => {
      if (perm === 'all') {
        return { ...prev, permissions: ['all'] };
      }
      const base = prev.permissions.filter((p) => p !== 'all');
      const next = base.includes(perm) ? base.filter((p) => p !== perm) : [...base, perm];
      return { ...prev, permissions: next.length ? next : ['catalog'] };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (form.id) {
        const payload = { name: form.name.trim(), phone: form.phone.trim() };
        if (!isEditingSelf) {
          payload.permissions = form.permissions;
          payload.status = form.status;
        }
        await adminService.updateAdmin(form.id, payload);
        notify(`Updated admin "${form.name}"`);
      } else {
        await adminService.createAdmin({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          password: form.password,
          permissions: form.permissions,
          status: form.status,
        });
        notify(`Created administrator "${form.email}"`);
      }
      setFormOpen(false);
      loadAdmins();
    } catch (err) {
      notify(err?.message || 'Could not save administrator.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Admin Team & RBAC</h1>
          <p>Provision store operators and control module-level access permissions.</p>
        </div>
        <button type="button" className="adm-btn adm-btn--primary" onClick={openCreate}>
          <Plus size={15} /> Invite Admin
        </button>
      </div>

      <div className="adm-card">
        {error && <ErrorPanel message={error} onRetry={loadAdmins} />}

        {loading ? (
          <TableSkeleton rows={4} />
        ) : !items.length ? (
          <EmptyPanel title="No administrator records" copy="Add a team member with role-based permissions." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Administrator</th>
                  <th>Modules</th>
                  <th>Last Login</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((adm) => {
                  const id = adm.id || adm._id;
                  const self = adminUser && (adminUser.id === id || adminUser._id === id);
                  return (
                    <tr key={id}>
                      <td>
                        <div>
                          <b>{adm.name}</b> {self && <span className="adm-badge is-info">You</span>}
                          <div style={{ fontSize: 11, color: '#6c776b' }}>{adm.email}</div>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          {(adm.permissions || ['all']).map((p) => (
                            <span key={p} className="adm-badge is-muted">{p}</span>
                          ))}
                        </div>
                      </td>
                      <td>{adm.lastLoginAt ? formatAdminDate(adm.lastLoginAt) : '—'}</td>
                      <td><StatusBadge value={adm.status} /></td>
                      <td>
                        <button type="button" className="adm-icon-btn" onClick={() => openEdit(adm)} aria-label="Edit admin">
                          <Edit3 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ModalShell open={formOpen} title={form.id ? `Edit Admin — ${form.name}` : 'Create Administrator'} onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSave} style={{ display: 'grid', gap: 12 }}>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Full Name *</span>
              <input className="adm-input" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Work Email *</span>
              <input type="email" className="adm-input" required disabled={Boolean(form.id)} value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Phone</span>
              <input className="adm-input" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
            </label>
            {!form.id && (
              <label className="adm-field">
                <span>Initial Password *</span>
                <input type="password" minLength={6} className="adm-input" required value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} />
              </label>
            )}
            <label className="adm-field">
              <span>Account Status</span>
              <select className="adm-input" disabled={isEditingSelf} value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                {form.id && <option value="suspended">Suspended</option>}
              </select>
            </label>
          </div>

          <div className="adm-field">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={14} /> Module Permissions
              {isEditingSelf && <small style={{ color: '#9c5700' }}>(Self permission modification blocked by security policy)</small>}
            </span>
            <div style={{ display: 'grid', gap: 6, marginTop: 4 }}>
              {PERMISSION_MODULES.map((mod) => (
                <label key={mod.id} className="adm-check">
                  <input
                    type="checkbox"
                    disabled={isEditingSelf}
                    checked={form.permissions.includes(mod.id)}
                    onChange={() => togglePermission(mod.id)}
                  />
                  <span>{mod.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" className="adm-btn adm-btn--primary" disabled={saving}>
              {saving ? 'Saving…' : form.id ? 'Update Admin' : 'Create Admin'}
            </button>
          </div>
        </form>
      </ModalShell>
    </>
  );
}

