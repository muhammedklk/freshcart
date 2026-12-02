import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Image as ImageIcon, Plus, Power, Trash2 } from 'lucide-react';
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
} from '../components/AdminUI';
import ImageUploader from '../components/ImageUploader';

const EMPTY_BANNER = {
  id: '',
  placement: 'hero',
  eyebrow: 'SEASONAL OFFER',
  title: '',
  subtitle: '',
  italicTitle: '',
  description: '',
  image: '',
  mobileImage: '',
  link: '/shop',
  ctaLabel: 'Shop now',
  promoCode: '',
  startDate: '',
  endDate: '',
  displayOrder: 1,
  active: true,
};

export default function AdminBannersPage() {
  const { notify } = useAdmin();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_BANNER);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadBanners = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.listBanners();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err?.message || 'Unable to load banners.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  const openCreate = () => {
    setForm({ ...EMPTY_BANNER, displayOrder: items.length + 1 });
    setFormOpen(true);
  };

  const openEdit = (bnr) => {
    setForm({
      id: bnr.id,
      placement: bnr.placement || 'hero',
      eyebrow: bnr.eyebrow || '',
      title: bnr.title || '',
      subtitle: bnr.subtitle || '',
      italicTitle: bnr.italicTitle || '',
      description: bnr.description || bnr.copy || '',
      image: bnr.image || '',
      mobileImage: bnr.mobileImage || '',
      link: bnr.link || bnr.ctaTo || '/shop',
      ctaLabel: bnr.ctaLabel || 'Shop now',
      promoCode: bnr.promoCode || '',
      startDate: bnr.startDate ? String(bnr.startDate).slice(0, 10) : '',
      endDate: bnr.endDate ? String(bnr.endDate).slice(0, 10) : '',
      displayOrder: bnr.displayOrder ?? 1,
      active: Boolean(bnr.active),
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminService.saveBanner(form.id || null, {
        placement: form.placement,
        eyebrow: form.eyebrow.trim(),
        title: form.title.trim(),
        subtitle: form.subtitle.trim(),
        italicTitle: form.italicTitle.trim(),
        description: form.description.trim(),
        image: form.image.trim(),
        mobileImage: form.mobileImage.trim(),
        link: form.link.trim() || '/shop',
        ctaLabel: form.ctaLabel.trim() || 'Shop now',
        promoCode: form.promoCode.trim(),
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        displayOrder: Number(form.displayOrder) || 1,
        active: Boolean(form.active),
      });
      notify(form.id ? `Updated banner "${form.title}"` : `Created banner "${form.title}"`);
      setFormOpen(false);
      loadBanners();
    } catch (err) {
      notify(err?.message || 'Could not save banner.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (bnr) => {
    try {
      await adminService.toggleBannerStatus(bnr.id);
      notify(`Banner "${bnr.title}" ${bnr.active ? 'paused' : 'activated'}`);
      loadBanners();
    } catch (err) {
      notify(err?.message || 'Could not toggle banner.', 'danger');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await adminService.deleteBanner(deleteTarget.id);
      notify(`Deleted banner "${deleteTarget.title}"`);
      setDeleteTarget(null);
      loadBanners();
    } catch (err) {
      notify(err?.message || 'Could not delete banner.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Banners & Merchandising</h1>
          <p>Schedule storefront hero and promotional campaigns with desktop and mobile artwork.</p>
        </div>
        <button type="button" className="adm-btn adm-btn--primary" onClick={openCreate}>
          <Plus size={15} /> Create Banner
        </button>
      </div>

      <div className="adm-card">
        {error && <ErrorPanel message={error} onRetry={loadBanners} />}

        {loading ? (
          <TableSkeleton rows={4} />
        ) : !items.length ? (
          <EmptyPanel title="No banners configured" copy="Add a hero or promo strip banner to highlight seasonal offers." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Banner</th>
                  <th>Placement</th>
                  <th>CTA / Link</th>
                  <th>Schedule</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((b) => (
                  <tr key={b.id}>
                    <td><b>#{b.displayOrder}</b></td>
                    <td>
                      <div className="adm-cell-product">
                        {b.image ? (
                          <img className="adm-thumb" src={b.image} alt={b.title} />
                        ) : (
                          <span className="adm-thumb" style={{ display: 'grid', placeItems: 'center', color: '#2e6b43' }}>
                            <ImageIcon size={17} />
                          </span>
                        )}
                        <div>
                          <b>{b.title} {b.italicTitle}</b>
                          <small>{b.subtitle || b.description || '—'}</small>
                        </div>
                      </div>
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{b.placement}</td>
                    <td>
                      <div style={{ fontSize: 12 }}>
                        <b>{b.ctaLabel || 'Shop now'}</b> {'->'} <code>{b.link || b.ctaTo}</code>
                        {b.promoCode && <div>Code: <b>{b.promoCode}</b></div>}
                      </div>
                    </td>
                    <td>
                      <small style={{ color: '#6c776b' }}>
                        {b.startDate ? formatAdminDate(b.startDate) : 'Now'} – {b.endDate ? formatAdminDate(b.endDate) : 'Ongoing'}
                      </small>
                    </td>
                    <td><StatusBadge value={b.active ? 'active' : 'inactive'} /></td>
                    <td>
                      <div className="adm-row-actions">
                        <button type="button" className="adm-icon-btn" onClick={() => handleToggle(b)} title="Toggle Active" aria-label="Toggle banner status">
                          <Power size={14} />
                        </button>
                        <button type="button" className="adm-icon-btn" onClick={() => openEdit(b)} aria-label="Edit banner">
                          <Edit3 size={14} />
                        </button>
                        <button type="button" className="adm-icon-btn adm-icon-btn--danger" onClick={() => setDeleteTarget(b)} aria-label="Delete banner">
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

      <ModalShell open={formOpen} wide title={form.id ? `Edit Banner — ${form.title}` : 'Create Banner'} onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSave} style={{ display: 'grid', gap: 12 }}>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Placement</span>
              <select className="adm-input" value={form.placement} onChange={(e) => setForm((p) => ({ ...p, placement: e.target.value }))}>
                <option value="hero">Hero Spotlight</option>
                <option value="promo_strip">Mid-Page Promo Strip</option>
                <option value="sidebar">Sidebar Banner</option>
              </select>
            </label>
            <label className="adm-field">
              <span>Display Order</span>
              <input type="number" min="1" className="adm-input" value={form.displayOrder} onChange={(e) => setForm((p) => ({ ...p, displayOrder: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Title *</span>
              <input className="adm-input" required value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Accent / Italic Suffix</span>
              <input className="adm-input" value={form.italicTitle} onChange={(e) => setForm((p) => ({ ...p, italicTitle: e.target.value }))} placeholder="delivered daily." />
            </label>
            <label className="adm-field">
              <span>Eyebrow Tag</span>
              <input className="adm-input" value={form.eyebrow} onChange={(e) => setForm((p) => ({ ...p, eyebrow: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Subtitle</span>
              <input className="adm-input" value={form.subtitle} onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>CTA Button Text</span>
              <input className="adm-input" value={form.ctaLabel} onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Target Link Route *</span>
              <input className="adm-input" value={form.link} onChange={(e) => setForm((p) => ({ ...p, link: e.target.value }))} placeholder="/shop?category=fruits" />
            </label>
            <label className="adm-field">
              <span>Promo Code Badge (Optional)</span>
              <input className="adm-input" value={form.promoCode} onChange={(e) => setForm((p) => ({ ...p, promoCode: e.target.value.toUpperCase() }))} />
            </label>
            <label className="adm-field">
              <span>Start Date</span>
              <input type="date" className="adm-input" value={form.startDate} onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>End Date</span>
              <input type="date" className="adm-input" value={form.endDate} onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))} />
            </label>
            <label className="adm-field adm-field--full">
              <span>Supporting Copy</span>
              <textarea rows={2} className="adm-textarea" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            </label>
            <ImageUploader type="banner" label="Desktop Banner Image" value={form.image} onChange={(image) => setForm((p) => ({ ...p, image }))} onNotify={notify} />
            <ImageUploader type="banner" label="Mobile Banner Image (Optional)" value={form.mobileImage} onChange={(mobileImage) => setForm((p) => ({ ...p, mobileImage }))} onNotify={notify} />
            <label className="adm-check adm-field--full">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))} />
              Banner active within schedule window
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" className="adm-btn adm-btn--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Banner'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        busy={saving}
        title="Delete Banner"
        message={`Remove banner "${deleteTarget?.title}"?`}
        confirmLabel="Delete Banner"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </>
  );
}

