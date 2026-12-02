import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Copy, Download, Edit3, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import {
  ConfirmDialog,
  EmptyPanel,
  ErrorPanel,
  ModalShell,
  PaginationBar,
  StatusBadge,
  TableSkeleton,
  downloadCSV,
  formatAdminINR,
} from '../components/AdminUI';
import ImageUploader from '../components/ImageUploader';

const EMPTY_FORM = {
  id: '',
  name: '',
  sku: '',
  slug: '',
  brand: '',
  category: '',
  price: '',
  originalPrice: '',
  unit: '500 g',
  weight: '500 g',
  stock: 25,
  status: 'active',
  badge: '',
  shortDescription: '',
  description: '',
  images: [],
  featured: false,
  bestseller: false,
  isNew: false,
  trending: false,
  variants: [],
  specs: { shelfLife: '', storage: '', origin: '' },
};

export default function AdminProductsPage() {
  const { notify } = useAdmin();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    q: '',
    category: 'all',
    brand: 'all',
    status: 'all',
    stockFilter: 'all',
    sort: 'newest',
    page: 1,
  });

  const [selectedIds, setSelectedIds] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [viewItem, setViewItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.listProducts({ ...filters, limit: 15 });
      setItems(res?.data || []);
      setPagination(res?.pagination || null);
      setSelectedIds([]);
    } catch (err) {
      setError(err?.message || 'Unable to load products.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    Promise.all([adminService.listCategories(), adminService.listBrands()])
      .then(([cats, brs]) => {
        setCategories(Array.isArray(cats) ? cats : []);
        setBrands(Array.isArray(brs) ? brs : []);
      })
      .catch(() => {});
  }, []);

  const openCreateModal = useCallback(() => {
    setForm({
      ...EMPTY_FORM,
      category: categories[0]?.id || categories[0]?.slug || 'fruits',
      brand: brands[0]?.name || 'FreshCart',
    });
    setFormOpen(true);
  }, [categories, brands]);

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      openCreateModal();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, openCreateModal]);

  const openEditModal = (prod) => {
    setForm({
      id: prod.id,
      name: prod.name || '',
      sku: prod.sku || '',
      slug: prod.slug || '',
      brand: prod.brand || '',
      category: prod.category || '',
      price: prod.price ?? '',
      originalPrice: prod.originalPrice ?? '',
      unit: prod.unit || '1 unit',
      weight: prod.weight || prod.unit || '',
      stock: prod.stock ?? 0,
      status: prod.status || 'active',
      badge: prod.badge || '',
      shortDescription: prod.shortDescription || '',
      description: prod.description || '',
      images: prod.images?.length ? prod.images : prod.image ? [prod.image] : [],
      featured: Boolean(prod.featured),
      bestseller: Boolean(prod.bestseller),
      isNew: Boolean(prod.isNew),
      trending: Boolean(prod.trending),
      variants: Array.isArray(prod.variants) ? prod.variants.map((v) => ({ ...v })) : [],
      specs: {
        shelfLife: prod.specs?.shelfLife || '',
        storage: prod.specs?.storage || '',
        origin: prod.specs?.origin || '',
      },
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const gallery = form.images.filter(Boolean);
    if (!gallery.length) {
      notify('Upload or add at least one product image.', 'danger');
      return;
    }

    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim() || undefined,
      slug: form.slug.trim() || undefined,
      brand: form.brand.trim(),
      category: form.category.trim().toLowerCase(),
      price: Number(form.price),
      originalPrice: form.originalPrice ? Number(form.originalPrice) : null,
      unit: form.unit.trim(),
      weight: form.weight.trim() || form.unit.trim(),
      stock: Number(form.stock),
      status: form.status,
      badge: form.badge.trim(),
      shortDescription: form.shortDescription.trim(),
      description: form.description.trim(),
      image: gallery[0],
      images: gallery,
      featured: form.featured,
      bestseller: form.bestseller,
      isNew: form.isNew,
      trending: form.trending,
      variants: form.variants
        .filter((v) => v.label && v.unit && v.price)
        .map((v) => ({
          label: v.label.trim(),
          unit: v.unit.trim(),
          price: Number(v.price),
          originalPrice: v.originalPrice ? Number(v.originalPrice) : null,
        })),
      specs: {
        brand: form.brand.trim(),
        netWeight: form.weight.trim() || form.unit.trim(),
        shelfLife: form.specs.shelfLife,
        storage: form.specs.storage,
        origin: form.specs.origin,
      },
    };

    setSaving(true);
    try {
      if (form.id) {
        await adminService.updateProduct(form.id, payload);
        notify(`Updated "${payload.name}"`);
      } else {
        await adminService.createProduct(payload);
        notify(`Created "${payload.name}"`);
      }
      setFormOpen(false);
      loadProducts();
    } catch (err) {
      notify(err?.message || 'Could not save product.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (prod) => {
    try {
      await adminService.duplicateProduct(prod.id);
      notify(`Duplicated "${prod.name}" as draft`);
      loadProducts();
    } catch (err) {
      notify(err?.message || 'Could not duplicate product.', 'danger');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await adminService.deleteProduct(deleteTarget.id);
      notify(`Deleted "${deleteTarget.name}"`);
      setDeleteTarget(null);
      loadProducts();
    } catch (err) {
      notify(err?.message || 'Could not delete product.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkAction = async (action, extra = {}) => {
    if (!selectedIds.length) return;
    try {
      const res = await adminService.bulkProducts({ ids: selectedIds, action, ...extra });
      notify(`Bulk update applied (${res?.affected ?? selectedIds.length} items)`);
      setBulkConfirmOpen(false);
      loadProducts();
    } catch (err) {
      notify(err?.message || 'Bulk action failed.', 'danger');
    }
  };

  const toggleAll = (checked) => {
    setSelectedIds(checked ? items.map((p) => p.id) : []);
  };

  const toggleOne = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const addVariant = () => {
    setForm((prev) => ({
      ...prev,
      variants: [...prev.variants, { label: '', unit: prev.unit || '500 g', price: prev.price || '', originalPrice: '' }],
    }));
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Product Catalog</h1>
          <p>Manage SKUs, pricing, weights, gallery media, badges, and publication status.</p>
        </div>
        <div className="adm-head-actions">
          <button
            type="button"
            className="adm-btn adm-btn--ghost"
            onClick={() =>
              downloadCSV(
                'freshcart-products.csv',
                items.map((p) => ({
                  id: p.id,
                  sku: p.sku,
                  name: p.name,
                  brand: p.brand,
                  category: p.category,
                  price: p.price,
                  stock: p.stock,
                  status: p.status,
                })),
              )
            }
          >
            <Download size={15} /> Export CSV
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={openCreateModal}>
            <Plus size={15} /> Add Product
          </button>
        </div>
      </div>

      <div className="adm-card">
        <div className="adm-toolbar">
          <div className="adm-filters-row">
            <div className="adm-search">
              <Search size={15} />
              <input
                type="search"
                value={filters.q}
                onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
                placeholder="Search name, SKU, brand..."
                aria-label="Search products"
              />
            </div>

            <select
              className="adm-select"
              value={filters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value, page: 1 }))}
              aria-label="Filter category"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            <select
              className="adm-select"
              value={filters.brand}
              onChange={(e) => setFilters((f) => ({ ...f, brand: e.target.value, page: 1 }))}
              aria-label="Filter brand"
            >
              <option value="all">All Brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.name}>{b.name}</option>
              ))}
            </select>

            <select
              className="adm-select"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
              aria-label="Filter status"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="inactive">Inactive</option>
            </select>

            <select
              className="adm-select"
              value={filters.stockFilter}
              onChange={(e) => setFilters((f) => ({ ...f, stockFilter: e.target.value, page: 1 }))}
              aria-label="Filter stock"
            >
              <option value="all">All Stock</option>
              <option value="in_stock">In Stock</option>
              <option value="low_stock">Low Stock</option>
              <option value="out_of_stock">Out of Stock</option>
            </select>

            <select
              className="adm-select"
              value={filters.sort}
              onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))}
              aria-label="Sort products"
            >
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="stock_asc">Lowest Stock</option>
              <option value="name">Name A–Z</option>
            </select>
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              padding: '10px 14px',
              borderRadius: 10,
              background: '#ecf3ea',
              marginBottom: 14,
            }}
          >
            <b style={{ fontSize: 13 }}>{selectedIds.length} product(s) selected</b>
            <div className="adm-row-actions" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => handleBulkAction('update_status', { status: 'active' })}>
                Set Active
              </button>
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => handleBulkAction('update_status', { status: 'inactive' })}>
                Set Inactive
              </button>
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => handleBulkAction('set_featured', { featured: true })}>
                Mark Featured
              </button>
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => handleBulkAction('adjust_stock', { stockDelta: 10 })}>
                +10 Stock
              </button>
              <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => setBulkConfirmOpen(true)}>
                Delete Selected
              </button>
            </div>
          </div>
        )}

        {error && <ErrorPanel message={error} onRetry={loadProducts} />}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : !items.length ? (
          <EmptyPanel
            title="No matching products"
            copy="Adjust search filters or add a new grocery item."
            action={
              <button type="button" className="adm-btn adm-btn--primary adm-btn--sm" onClick={openCreateModal}>
                <Plus size={14} /> Add Product
              </button>
            }
          />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th style={{ width: 38 }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.length === items.length && items.length > 0}
                      onChange={(e) => toggleAll(e.target.checked)}
                      aria-label="Select all products"
                    />
                  </th>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((prod) => (
                  <tr key={prod.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(prod.id)}
                        onChange={() => toggleOne(prod.id)}
                        aria-label={`Select ${prod.name}`}
                      />
                    </td>
                    <td>
                      <div className="adm-cell-product">
                        <img className="adm-thumb" src={prod.image} alt={prod.name} />
                        <div>
                          <b>{prod.name}</b>
                          <small>{prod.sku} · {prod.brand} · {prod.unit}</small>
                        </div>
                      </div>
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{prod.category}</td>
                    <td>
                      <b>{formatAdminINR(prod.price)}</b>
                      {prod.originalPrice > prod.price && (
                        <div style={{ fontSize: 11, color: '#6c776b', textDecoration: 'line-through' }}>
                          {formatAdminINR(prod.originalPrice)}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <b>{prod.stock}</b>
                        <StatusBadge value={prod.availability || (prod.stock <= 0 ? 'Out of stock' : 'In stock')} />
                      </div>
                    </td>
                    <td><StatusBadge value={prod.status} /></td>
                    <td>
                      <div className="adm-row-actions">
                        <button type="button" className="adm-icon-btn" onClick={() => setViewItem(prod)} title="Inspect" aria-label="View product">
                          <Eye size={14} />
                        </button>
                        <button type="button" className="adm-icon-btn" onClick={() => openEditModal(prod)} title="Edit" aria-label="Edit product">
                          <Edit3 size={14} />
                        </button>
                        <button type="button" className="adm-icon-btn" onClick={() => handleDuplicate(prod)} title="Duplicate as draft" aria-label="Duplicate product">
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          className="adm-icon-btn adm-icon-btn--danger"
                          onClick={() => setDeleteTarget(prod)}
                          title="Delete"
                          aria-label="Delete product"
                        >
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

        <PaginationBar pagination={pagination} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </div>

      <ModalShell
        open={formOpen}
        wide
        title={form.id ? `Edit Product — ${form.name}` : 'Create New Product'}
        subtitle="Changes publish directly to the live store catalog based on selected status."
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSave} style={{ display: 'grid', gap: 14 }}>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Product Name *</span>
              <input className="adm-input" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>SKU (auto if empty)</span>
              <input className="adm-input" value={form.sku} onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value }))} placeholder="SKU-FC-101" />
            </label>

            <label className="adm-field">
              <span>Category *</span>
              <select className="adm-input" required value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="adm-field">
              <span>Brand *</span>
              <input
                list="adm-brands-datalist"
                className="adm-input"
                required
                value={form.brand}
                onChange={(e) => setForm((p) => ({ ...p, brand: e.target.value }))}
              />
              <datalist id="adm-brands-datalist">
                {brands.map((b) => <option key={b.id} value={b.name} />)}
              </datalist>
            </label>

            <label className="adm-field">
              <span>Selling Price (INR) *</span>
              <input type="number" min="1" step="0.01" className="adm-input" required value={form.price} onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Original / MRP Price (INR)</span>
              <input type="number" min="1" step="0.01" className="adm-input" value={form.originalPrice} onChange={(e) => setForm((p) => ({ ...p, originalPrice: e.target.value }))} />
            </label>

            <label className="adm-field">
              <span>Unit Label *</span>
              <input className="adm-input" required value={form.unit} onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))} placeholder="e.g. 500 g, 1 L, 6 pcs" />
            </label>
            <label className="adm-field">
              <span>Weight / Pack Size</span>
              <input className="adm-input" value={form.weight} onChange={(e) => setForm((p) => ({ ...p, weight: e.target.value }))} placeholder="e.g. 500 g" />
            </label>

            <label className="adm-field">
              <span>Stock Quantity *</span>
              <input type="number" min="0" className="adm-input" required value={form.stock} onChange={(e) => setForm((p) => ({ ...p, stock: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Visibility Status</span>
              <select className="adm-input" value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}>
                <option value="active">Active (Visible)</option>
                <option value="draft">Draft (Hidden)</option>
                <option value="inactive">Inactive (Archived)</option>
              </select>
            </label>

            <label className="adm-field">
              <span>Promo Badge</span>
              <input className="adm-input" value={form.badge} onChange={(e) => setForm((p) => ({ ...p, badge: e.target.value }))} placeholder="Fresh, Best seller, Organic" />
            </label>
            <label className="adm-field">
              <span>URL Slug (auto if blank)</span>
              <input className="adm-input" value={form.slug} onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))} />
            </label>

            <label className="adm-field adm-field--full">
              <span>Short Summary</span>
              <input className="adm-input" value={form.shortDescription} onChange={(e) => setForm((p) => ({ ...p, shortDescription: e.target.value }))} placeholder="Concise single-line storefront summary" />
            </label>

            <label className="adm-field adm-field--full">
              <span>Full Description</span>
              <textarea rows={3} className="adm-textarea" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            </label>

            <div className="adm-field adm-field--full" style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
              <label className="adm-check"><input type="checkbox" checked={form.featured} onChange={(e) => setForm((p) => ({ ...p, featured: e.target.checked }))} /> Featured</label>
              <label className="adm-check"><input type="checkbox" checked={form.bestseller} onChange={(e) => setForm((p) => ({ ...p, bestseller: e.target.checked }))} /> Best seller</label>
              <label className="adm-check"><input type="checkbox" checked={form.isNew} onChange={(e) => setForm((p) => ({ ...p, isNew: e.target.checked }))} /> New arrival</label>
              <label className="adm-check"><input type="checkbox" checked={form.trending} onChange={(e) => setForm((p) => ({ ...p, trending: e.target.checked }))} /> Trending</label>
            </div>

            <ImageUploader
              multiple
              type="product"
              label="Product Gallery (first image is primary storefront thumbnail)"
              value={form.images}
              onChange={(images) => setForm((p) => ({ ...p, images }))}
              onNotify={notify}
            />

            <label className="adm-field">
              <span>Shelf Life</span>
              <input className="adm-input" value={form.specs.shelfLife} onChange={(e) => setForm((p) => ({ ...p, specs: { ...p.specs, shelfLife: e.target.value } }))} placeholder="e.g. 5 days refrigerated" />
            </label>
            <label className="adm-field">
              <span>Origin / Storage</span>
              <input className="adm-input" value={form.specs.origin} onChange={(e) => setForm((p) => ({ ...p, specs: { ...p.specs, origin: e.target.value } }))} placeholder="e.g. Nilgiris Farms" />
            </label>
          </div>

          <div className="adm-field adm-field--full">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Pack Variants ({form.variants.length})</span>
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={addVariant}>
                <Plus size={13} /> Add Variant
              </button>
            </div>
            {form.variants.map((v, idx) => (
              <div key={idx} className="adm-variant-row">
                <input className="adm-input" placeholder="Label" value={v.label} onChange={(e) => setForm((p) => { const next = [...p.variants]; next[idx] = { ...v, label: e.target.value }; return { ...p, variants: next }; })} />
                <input className="adm-input" placeholder="Unit" value={v.unit} onChange={(e) => setForm((p) => { const next = [...p.variants]; next[idx] = { ...v, unit: e.target.value }; return { ...p, variants: next }; })} />
                <input type="number" className="adm-input" placeholder="Price" value={v.price} onChange={(e) => setForm((p) => { const next = [...p.variants]; next[idx] = { ...v, price: e.target.value }; return { ...p, variants: next }; })} />
                <input type="number" className="adm-input" placeholder="MRP" value={v.originalPrice || ''} onChange={(e) => setForm((p) => { const next = [...p.variants]; next[idx] = { ...v, originalPrice: e.target.value }; return { ...p, variants: next }; })} />
                <button type="button" className="adm-icon-btn adm-icon-btn--danger" aria-label="Remove variant" onClick={() => setForm((p) => ({ ...p, variants: p.variants.filter((_, i) => i !== idx) }))}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" className="adm-btn adm-btn--primary" disabled={saving}>
              {saving ? 'Saving…' : form.id ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        open={Boolean(viewItem)}
        title={viewItem?.name || 'Product Detail'}
        subtitle={`${viewItem?.sku || ''} · ${viewItem?.brand || ''}`}
        onClose={() => setViewItem(null)}
      >
        {viewItem && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div className="adm-img-grid">
              {(viewItem.images?.length ? viewItem.images : [viewItem.image]).filter(Boolean).map((img, i) => (
                <div className="adm-img-tile" key={i}><img src={img} alt={viewItem.name} /></div>
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <StatusBadge value={viewItem.status} />
              <StatusBadge value={viewItem.availability || (viewItem.stock <= 0 ? 'Out of stock' : 'In stock')} />
              {viewItem.featured && <StatusBadge value="active" label="Featured" />}
              {viewItem.bestseller && <StatusBadge value="confirmed" label="Best Seller" />}
            </div>
            <p style={{ margin: 0, fontSize: 13 }}>{viewItem.shortDescription || viewItem.description || 'No description provided.'}</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, fontSize: 13 }}>
              <div><small style={{ color: '#6c776b' }}>Price</small><div><b>{formatAdminINR(viewItem.price)}</b></div></div>
              <div><small style={{ color: '#6c776b' }}>Unit</small><div><b>{viewItem.unit}</b></div></div>
              <div><small style={{ color: '#6c776b' }}>Stock</small><div><b>{viewItem.stock}</b></div></div>
            </div>
          </div>
        )}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        busy={saving}
        title="Delete Product"
        message={`Permanently delete "${deleteTarget?.name}" (${deleteTarget?.sku}) from the catalog? Active order history snapshots remain intact.`}
        confirmLabel="Delete Product"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />

      <ConfirmDialog
        open={bulkConfirmOpen}
        danger
        title="Bulk Delete Products"
        message={`Delete all ${selectedIds.length} selected products? This cannot be undone.`}
        confirmLabel="Delete All Selected"
        onCancel={() => setBulkConfirmOpen(false)}
        onConfirm={() => handleBulkAction('delete')}
      />
    </>
  );
}
