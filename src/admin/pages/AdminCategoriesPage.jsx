import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import {
  EmptyPanel,
  ErrorPanel,
  ModalShell,
  StatusBadge,
  TableSkeleton,
} from '../components/AdminUI';
import ImageUploader from '../components/ImageUploader';

const EMPTY_CATEGORY = {
  id: '',
  name: '',
  slug: '',
  description: '',
  image: '',
  displayOrder: 1,
  status: 'active',
};

export default function AdminCategoriesPage() {
  const { notify } = useAdmin();
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_CATEGORY);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reassignTo, setReassignTo] = useState('');

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.listCategories({ q, status });
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err?.message || 'Unable to load categories.');
    } finally {
      setLoading(false);
    }
  }, [q, status]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openCreate = () => {
    setForm({ ...EMPTY_CATEGORY, displayOrder: items.length + 1 });
    setFormOpen(true);
  };

  const openEdit = (cat) => {
    setForm({
      id: cat.id,
      name: cat.name || '',
      slug: cat.slug || '',
      description: cat.description || '',
      image: cat.image || '',
      displayOrder: cat.displayOrder ?? 1,
      status: cat.status || 'active',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.image.trim()) {
      notify('Please upload or paste a category image URL.', 'danger');
      return;
    }
    setSaving(true);
    try {
      await adminService.saveCategory(form.id || null, {
        name: form.name.trim(),
        slug: form.slug.trim() || undefined,
        description: form.description.trim(),
        image: form.image.trim(),
        displayOrder: Number(form.displayOrder) || 1,
        status: form.status,
      });
      notify(form.id ? `Updated "${form.name}"` : `Created "${form.name}"`);
      setFormOpen(false);
      loadCategories();
    } catch (err) {
      notify(err?.message || 'Could not save category.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index, delta) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    const orders = next.map((c, idx) => ({ id: c.id, displayOrder: idx + 1 }));
    setItems(next.map((c, idx) => ({ ...c, displayOrder: idx + 1 })));
    try {
      await adminService.reorderCategories(orders);
      notify('Category display order updated');
    } catch (err) {
      notify(err?.message || 'Reorder failed.', 'danger');
      loadCategories();
    }
  };

  const openDelete = (cat) => {
    const fallback = items.find((c) => c.id !== cat.id)?.id || '';
    setReassignTo(cat.productCount > 0 ? fallback : '');
    setDeleteTarget(cat);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await adminService.deleteCategory(deleteTarget.id, reassignTo);
      notify(`Deleted category "${deleteTarget.name}"`);
      setDeleteTarget(null);
      loadCategories();
    } catch (err) {
      notify(err?.message || 'Could not delete category.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Category Management</h1>
          <p>Organize storefront aisles, hero ordering, artwork, and safe product reassignment.</p>
        </div>
        <button type="button" className="adm-btn adm-btn--primary" onClick={openCreate}>
          <Plus size={15} /> Add Category
        </button>
      </div>

      <div className="adm-card">
        <div className="adm-toolbar">
          <div className="adm-filters-row">
            <div className="adm-search">
              <Search size={15} />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search category name or slug..." />
            </div>
            <select className="adm-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {error && <ErrorPanel message={error} onRetry={loadCategories} />}

        {loading ? (
          <TableSkeleton rows={5} />
        ) : !items.length ? (
          <EmptyPanel title="No categories found" copy="Create your first grocery category to organize products." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Category</th>
                  <th>Slug</th>
                  <th>Products</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((cat, idx) => (
                  <tr key={cat.id}>
                    <td>
                      <div className="adm-row-actions">
                        <b style={{ minWidth: 20 }}>#{cat.displayOrder}</b>
                        <button type="button" className="adm-icon-btn" disabled={idx === 0} onClick={() => handleMove(idx, -1)} aria-label="Move up">
                          <ArrowUp size={13} />
                        </button>
                        <button type="button" className="adm-icon-btn" disabled={idx === items.length - 1} onClick={() => handleMove(idx, 1)} aria-label="Move down">
                          <ArrowDown size={13} />
                        </button>
                      </div>
                    </td>
                    <td>
                      <div className="adm-cell-product">
                        <img className="adm-thumb" src={cat.image} alt={cat.name} />
                        <div>
                          <b>{cat.name}</b>
                          <small>{cat.description || '—'}</small>
                        </div>
                      </div>
                    </td>
                    <td><code>{cat.slug}</code></td>
                    <td><b>{cat.productCount ?? 0}</b></td>
                    <td><StatusBadge value={cat.status} /></td>
                    <td>
                      <div className="adm-row-actions">
                        <button type="button" className="adm-icon-btn" onClick={() => openEdit(cat)} aria-label="Edit category">
                          <Edit3 size={14} />
                        </button>
                        <button type="button" className="adm-icon-btn adm-icon-btn--danger" onClick={() => openDelete(cat)} aria-label="Delete category">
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

      <ModalShell open={formOpen} title={form.id ? `Edit Category — ${form.name}` : 'Create Category'} onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSave} style={{ display: 'grid', gap: 12 }}>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Category Name *</span>
              <input className="adm-input" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Slug</span>
              <input className="adm-input" value={form.slug} onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))} placeholder="Auto-generated if empty" />
            </label>
            <label className="adm-field">
              <span>Display Order</span>
              <input type="number" min="1" className="adm-input" value={form.displayOrder} onChange={(e) => setForm((p) => ({ ...p, displayOrder: e.target.value }))} />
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
            <ImageUploader type="category" label="Category Image *" value={form.image} onChange={(image) => setForm((p) => ({ ...p, image }))} onNotify={notify} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" className="adm-btn adm-btn--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Category'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell open={Boolean(deleteTarget)} title={`Delete Category — ${deleteTarget?.name}`} onClose={() => setDeleteTarget(null)}>
        {deleteTarget && (
          <div style={{ display: 'grid', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 13 }}>
              {deleteTarget.productCount > 0
                ? `This category currently owns ${deleteTarget.productCount} product(s). Select another category to safely reassign them before deletion.`
                : `No products reference "${deleteTarget.name}". Confirm deletion below.`}
            </p>
            {deleteTarget.productCount > 0 && (
              <label className="adm-field">
                <span>Reassign Existing Products To *</span>
                <select className="adm-input" value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}>
                  {items
                    .filter((c) => c.id !== deleteTarget.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.name} ({c.productCount ?? 0} items)</option>
                    ))}
                </select>
              </label>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button
                type="button"
                className="adm-btn adm-btn--danger"
                disabled={saving || (deleteTarget.productCount > 0 && !reassignTo)}
                onClick={confirmDelete}
              >
                {saving ? 'Deleting…' : 'Delete Category'}
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </>
  );
}

