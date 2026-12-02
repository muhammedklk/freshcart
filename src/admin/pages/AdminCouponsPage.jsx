import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Power, Trash2 } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import {
  ConfirmDialog,
  EmptyPanel,
  ErrorPanel,
  ModalShell,
  StatusBadge,
  TableSkeleton,
  formatAdminDate,
  formatAdminINR,
} from '../components/AdminUI';

const EMPTY_COUPON = {
  existingCode: '',
  code: '',
  type: 'percent',
  value: 10,
  minOrder: 499,
  maxDiscount: 200,
  description: '',
  expiryDate: '',
  usageLimit: '',
  perCustomerLimit: 1,
  active: true,
};

export default function AdminCouponsPage() {
  const { notify } = useAdmin();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_COUPON);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.listCoupons();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err?.message || 'Unable to fetch coupons.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  const openCreate = () => {
    setForm(EMPTY_COUPON);
    setFormOpen(true);
  };

  const openEdit = (cp) => {
    setForm({
      existingCode: cp.code,
      code: cp.code,
      type: cp.type,
      value: cp.value,
      minOrder: cp.minOrder ?? 0,
      maxDiscount: cp.maxDiscount ?? '',
      description: cp.description || '',
      expiryDate: cp.expiryDate ? String(cp.expiryDate).slice(0, 10) : '',
      usageLimit: cp.usageLimit ?? '',
      perCustomerLimit: cp.perCustomerLimit ?? '',
      active: Boolean(cp.active),
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminService.saveCoupon(form.existingCode || null, {
        code: form.code.trim().toUpperCase(),
        type: form.type,
        value: Number(form.value),
        minOrder: Number(form.minOrder) || 0,
        maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : null,
        description: form.description.trim(),
        expiryDate: form.expiryDate || null,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
        perCustomerLimit: form.perCustomerLimit ? Number(form.perCustomerLimit) : null,
        active: Boolean(form.active),
      });
      notify(form.existingCode ? `Updated coupon ${form.code.toUpperCase()}` : `Created coupon ${form.code.toUpperCase()}`);
      setFormOpen(false);
      loadCoupons();
    } catch (err) {
      notify(err?.message || 'Could not save coupon.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (cp) => {
    try {
      await adminService.toggleCouponStatus(cp.code);
      notify(`Coupon ${cp.code} ${cp.active ? 'deactivated' : 'activated'}`);
      loadCoupons();
    } catch (err) {
      notify(err?.message || 'Toggle failed.', 'danger');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await adminService.deleteCoupon(deleteTarget.code);
      notify(`Deleted coupon ${deleteTarget.code}`);
      setDeleteTarget(null);
      loadCoupons();
    } catch (err) {
      notify(err?.message || 'Could not delete coupon.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Coupons & Promo Codes</h1>
          <p>Configure discount campaigns, per-customer caps, usage limits, and live redemptions.</p>
        </div>
        <button type="button" className="adm-btn adm-btn--primary" onClick={openCreate}>
          <Plus size={15} /> Create Coupon
        </button>
      </div>

      <div className="adm-card">
        {error && <ErrorPanel message={error} onRetry={loadCoupons} />}

        {loading ? (
          <TableSkeleton rows={5} />
        ) : !items.length ? (
          <EmptyPanel title="No coupons configured" copy="Create your first checkout promo code." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Discount</th>
                  <th>Rules</th>
                  <th>Redemptions</th>
                  <th>Expires</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((cp) => (
                  <tr key={cp.code}>
                    <td>
                      <b style={{ letterSpacing: '0.04em', color: '#2e6b43' }}>{cp.code}</b>
                      <div style={{ fontSize: 11, color: '#6c776b' }}>{cp.description || '—'}</div>
                    </td>
                    <td>
                      <b>{cp.type === 'percent' ? `${cp.value}% OFF` : `${formatAdminINR(cp.value)} FLAT`}</b>
                      {cp.maxDiscount ? <div style={{ fontSize: 11, color: '#6c776b' }}>Cap {formatAdminINR(cp.maxDiscount)}</div> : null}
                    </td>
                    <td>
                      <div style={{ fontSize: 12 }}>
                        Min {formatAdminINR(cp.minOrder)}
                        {cp.perCustomerLimit ? ` · ${cp.perCustomerLimit}/user` : ''}
                      </div>
                    </td>
                    <td>
                      <b>{cp.orderCount ?? cp.usedCount ?? 0}</b>
                      {cp.usageLimit ? ` / ${cp.usageLimit}` : ' (∞)'}
                      <div style={{ fontSize: 11, color: '#6c776b' }}>Saved {formatAdminINR(cp.totalDiscountGiven || 0)}</div>
                    </td>
                    <td>{cp.expiryDate ? formatAdminDate(cp.expiryDate) : 'No expiry'}</td>
                    <td><StatusBadge value={cp.active ? 'active' : 'inactive'} /></td>
                    <td>
                      <div className="adm-row-actions">
                        <button type="button" className="adm-icon-btn" onClick={() => handleToggle(cp)} title="Toggle Active" aria-label="Toggle coupon status">
                          <Power size={14} />
                        </button>
                        <button type="button" className="adm-icon-btn" onClick={() => openEdit(cp)} aria-label="Edit coupon">
                          <Edit3 size={14} />
                        </button>
                        <button type="button" className="adm-icon-btn adm-icon-btn--danger" onClick={() => setDeleteTarget(cp)} aria-label="Delete coupon">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ModalShell open={formOpen} title={form.existingCode ? `Edit Coupon — ${form.existingCode}` : 'Create Coupon'} onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSave} style={{ display: 'grid', gap: 12 }}>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Promo Code *</span>
              <input
                className="adm-input"
                required
                disabled={Boolean(form.existingCode)}
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                placeholder="FRESH20"
              />
            </label>
            <label className="adm-field">
              <span>Discount Type *</span>
              <select className="adm-input" value={form.type} onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}>
                <option value="percent">Percentage (%)</option>
                <option value="flat">Flat Amount (INR)</option>
              </select>
            </label>
            <label className="adm-field">
              <span>Discount Value *</span>
              <input type="number" min="1" className="adm-input" required value={form.value} onChange={(e) => setForm((p) => ({ ...p, value: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Minimum Order Amount</span>
              <input type="number" min="0" className="adm-input" value={form.minOrder} onChange={(e) => setForm((p) => ({ ...p, minOrder: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Max Discount Cap (Optional)</span>
              <input type="number" min="0" className="adm-input" value={form.maxDiscount} onChange={(e) => setForm((p) => ({ ...p, maxDiscount: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Expiry Date</span>
              <input type="date" className="adm-input" value={form.expiryDate} onChange={(e) => setForm((p) => ({ ...p, expiryDate: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Total Usage Limit</span>
              <input type="number" min="1" className="adm-input" value={form.usageLimit} onChange={(e) => setForm((p) => ({ ...p, usageLimit: e.target.value }))} placeholder="Unlimited if empty" />
            </label>
            <label className="adm-field">
              <span>Per-Customer Limit</span>
              <input type="number" min="1" className="adm-input" value={form.perCustomerLimit} onChange={(e) => setForm((p) => ({ ...p, perCustomerLimit: e.target.value }))} placeholder="1" />
            </label>
            <label className="adm-field adm-field--full">
              <span>Campaign Description</span>
              <input className="adm-input" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Weekend farm harvest savings" />
            </label>
            <label className="adm-check adm-field--full">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))} />
              Active immediately for customer checkout
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" className="adm-btn adm-btn--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Coupon'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        busy={saving}
        title="Delete Coupon"
        message={`Delete promo code "${deleteTarget?.code}"? Customers will no longer be able to redeem it.`}
        confirmLabel="Delete Coupon"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </>
  );
}

