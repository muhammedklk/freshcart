import React, { useCallback, useEffect, useState } from 'react';
import { Award, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import {
  ConfirmDialog,
  EmptyPanel,
  ErrorPanel,
  ModalShell,
  StatusBadge,
  TableSkeleton,
} from '../components/AdminUI';
import ImageUploader from '../components/ImageUploader';

const EMPTY_BRAND = {
  id: '',
  name: '',
  slug: '',
  logo: '',
  description: '',
  status: 'active',
};

export default function AdminBrandsPage() {
  const { notify } = useAdmin();
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_BRAND);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadBrands = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.listBrands({ q, status });
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err?.message || 'Unable to load brands.');
    } finally {
      setLoading(false);
    }
  }, [q, status]);

  useEffect(() => {
    loadBrands();
  }, [loadBrands]);

  const openCreate = () => {
    setForm(EMPTY_BRAND);
    setFormOpen(true);
  };

  const openEdit = (brand) => {
    setForm({
      id: brand.id,
      name: brand.name || '',
      slug: brand.slug || '',
      logo: brand.logo || '',
      description: brand.description || '',
      status: brand.status || 'active',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminService.saveBrand(form.id || null, {
        name: form.name.trim(),
        slug: form.slug.trim() || undefined,
        logo: form.logo.trim(),
        description: form.description.trim(),
        status: form.status,
      });
      notify(form.id ? `Updated "${form.name}"` : `Created "${form.name}"`);
      setFormOpen(false);
      loadBrands();
    } catch (err) {
      notify(err?.message || 'Could not save brand.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await adminService.deleteBrand(deleteTarget.id, deleteTarget.productCount > 0);
      notify(`Removed brand "${deleteTarget.name}"`);
      setDeleteTarget(null);
      loadBrands();
    } catch (err) {
      notify(err?.message || 'Could not remove brand.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Brand Directory</h1>
          <p>Curate featured food makers, logos, and product counts across the store.</p>
        </div>
        <button type="button" className="adm-btn adm-btn--primary" onClick={openCreate}>
          <Plus size={15} /> Add Brand
        </button>
      </div>

      <div className="adm-card">
        <div className="adm-toolbar">
          <div className="adm-filters-row">
            <div className="adm-search">
              <Search size={15} />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search brand name or slug..." />
            </div>
            <select className="adm-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {error && <ErrorPanel message={error} onRetry={loadBrands} />}

        {loading ? (
          <TableSkeleton rows={5} />
        ) : !items.length ? (
          <EmptyPanel title="No brands found" copy="Add a supplier or producer brand to organize SKUs." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Brand</th>
                  <th>Slug</th>
                  <th>Products</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((brand) => (
                  <tr key={brand.id}>
                    <td>
                      <div className="adm-cell-product">
                        {brand.logo ? (
                          <img className="adm-thumb" src={brand.logo} alt={brand.name} />
                        ) : (
                          <span className="adm-thumb" style={{ display: 'grid', placeItems: 'center', color: '#2e6b43' }}>
                            <Award size={18} />
                          </span>
                        )}
                        <div>
                          <b>{brand.name}</b>
                          <small>{brand.description || '—'}</small>
                        </div>
                      </div>
                    </td>
                    <td><code>{brand.slug}</code></td>
                    <td><b>{brand.productCount ?? 0}</b></td>
                    <td><StatusBadge value={brand.status} /></td>
                    <td>
                      <div className="adm-row-actions">
                        <button type="button" className="adm-icon-btn" onClick={() => openEdit(brand)} aria-label="Edit brand">
                          <Edit3 size={14} />
                        </button>
                        <button type="button" className="adm-icon-btn adm-icon-btn--danger" onClick={() => setDeleteTarget(brand)} aria-label="Delete brand">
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

      <ModalShell open={formOpen} title={form.id ? `Edit Brand — ${form.name}` : 'Create Brand'} onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSave} style={{ display: 'grid', gap: 12 }}>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Brand Name *</span>
              <input className="adm-input" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Slug</span>
              <input className="adm-input" value={form.slug} onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))} placeholder="Auto-generated if blank" />
            </label>
            <label className="adm-field">
              <span>Status</span>
              <select className="adm-input" value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label className="adm-field adm-field--full">
              <span>Description</span>
              <textarea rows={2} className="adm-textarea" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            </label>
            <ImageUploader type="brand" label="Brand Logo" value={form.logo} onChange={(logo) => setForm((p) => ({ ...p, logo }))} onNotify={notify} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" className="adm-btn adm-btn--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Brand'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        busy={saving}
        title="Delete Brand"
        message={
          deleteTarget?.productCount > 0
            ? `"${deleteTarget.name}" is linked to ${deleteTarget.productCount} product(s). Removing the brand record keeps those products active under their existing brand label.`
            : `Delete brand "${deleteTarget?.name}"?`
        }
        confirmLabel="Remove Brand"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </>
  );
}

