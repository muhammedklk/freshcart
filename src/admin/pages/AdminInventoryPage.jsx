import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Boxes, Download, Edit3, History, PackageX, Search } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import {
  EmptyPanel,
  ErrorPanel,
  ModalShell,
  PaginationBar,
  StatCard,
  StatusBadge,
  TableSkeleton,
  downloadCSV,
  formatAdminDateTime,
} from '../components/AdminUI';

export default function AdminInventoryPage() {
  const { notify } = useAdmin();
  const [tab, setTab] = useState('levels');

  // Stock levels tab
  const [summary, setSummary] = useState({ totalStockUnits: 0, lowStockCount: 0, outOfStockCount: 0, lowStockThreshold: 10 });
  const [items, setItems] = useState([]);
  const [levelPagination, setLevelPagination] = useState(null);
  const [levelFilters, setLevelFilters] = useState({ q: '', state: 'all', page: 1 });
  const [levelLoading, setLevelLoading] = useState(true);
  const [levelError, setLevelError] = useState('');

  // Ledger history tab
  const [txs, setTxs] = useState([]);
  const [txPagination, setTxPagination] = useState(null);
  const [txFilters, setTxFilters] = useState({ q: '', type: 'all', page: 1 });
  const [txLoading, setTxLoading] = useState(false);
  const [txError, setTxError] = useState('');

  // Adjust modal
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [newStock, setNewStock] = useState(0);
  const [reason, setReason] = useState('Warehouse count reconciliation');
  const [saving, setSaving] = useState(false);

  const loadLevels = useCallback(async () => {
    setLevelLoading(true);
    setLevelError('');
    try {
      const res = await adminService.getInventorySummary({ ...levelFilters, limit: 20 });
      setSummary(res?.data?.summary || { totalStockUnits: 0, lowStockCount: 0, outOfStockCount: 0, lowStockThreshold: 10 });
      setItems(res?.data?.items || []);
      setLevelPagination(res?.pagination || null);
    } catch (err) {
      setLevelError(err?.message || 'Unable to load inventory overview.');
    } finally {
      setLevelLoading(false);
    }
  }, [levelFilters]);

  const loadLedger = useCallback(async () => {
    setTxLoading(true);
    setTxError('');
    try {
      const res = await adminService.listInventoryTransactions({ ...txFilters, limit: 25 });
      setTxs(res?.data || []);
      setTxPagination(res?.pagination || null);
    } catch (err) {
      setTxError(err?.message || 'Unable to load inventory ledger.');
    } finally {
      setTxLoading(false);
    }
  }, [txFilters]);

  useEffect(() => {
    loadLevels();
  }, [loadLevels]);

  useEffect(() => {
    if (tab === 'ledger') loadLedger();
  }, [tab, loadLedger]);

  const openAdjust = (prod) => {
    setAdjustTarget(prod);
    setNewStock(prod.stock ?? 0);
    setReason('Manual warehouse restock / audit');
  };

  const handleSaveStock = async (e) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setSaving(true);
    try {
      await adminService.updateStock(adjustTarget.id, { stock: Number(newStock), reason: reason.trim() });
      notify(`Stock for "${adjustTarget.name}" set to ${Number(newStock)}`);
      setAdjustTarget(null);
      loadLevels();
      if (tab === 'ledger') loadLedger();
    } catch (err) {
      notify(err?.message || 'Could not update stock.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Inventory & Stock Ledger</h1>
          <p>Monitor low-stock thresholds, reconcile shelf quantities, and audit every unit movement.</p>
        </div>
        <div className="adm-head-actions">
          <button
            type="button"
            className={`adm-btn adm-btn--sm ${tab === 'levels' ? 'adm-btn--primary' : 'adm-btn--ghost'}`}
            onClick={() => setTab('levels')}
          >
            <Boxes size={14} /> Stock Levels
          </button>
          <button
            type="button"
            className={`adm-btn adm-btn--sm ${tab === 'ledger' ? 'adm-btn--primary' : 'adm-btn--ghost'}`}
            onClick={() => setTab('ledger')}
          >
            <History size={14} /> Movement Ledger
          </button>
        </div>
      </div>

      <section className="adm-stats-grid">
        <StatCard index={0} label="Total Units in Stock" value={summary.totalStockUnits ?? 0} hint="Across all catalog SKUs" icon={Boxes} />
        <StatCard
          index={1}
          label="Low Stock SKUs"
          value={summary.lowStockCount ?? 0}
          hint={`Threshold: <= ${summary.lowStockThreshold ?? 10} units`}
          icon={AlertTriangle}
          tone="warn"
        />
        <StatCard index={2} label="Out of Stock SKUs" value={summary.outOfStockCount ?? 0} hint="Require immediate restock" icon={PackageX} tone="danger" />
      </section>

      {tab === 'levels' ? (
        <div className="adm-card">
          <div className="adm-toolbar">
            <div className="adm-filters-row">
              <div className="adm-search">
                <Search size={15} />
                <input
                  type="search"
                  value={levelFilters.q}
                  onChange={(e) => setLevelFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
                  placeholder="Search product name, SKU, brand..."
                />
              </div>
              <select
                className="adm-select"
                value={levelFilters.state}
                onChange={(e) => setLevelFilters((f) => ({ ...f, state: e.target.value, page: 1 }))}
              >
                <option value="all">All Stock States</option>
                <option value="low">Low Stock Only</option>
                <option value="out">Out of Stock Only</option>
                <option value="healthy">Healthy Stock</option>
              </select>
            </div>
            <button
              type="button"
              className="adm-btn adm-btn--ghost adm-btn--sm"
              onClick={() =>
                downloadCSV(
                  'freshcart-inventory-levels.csv',
                  items.map((p) => ({ sku: p.sku, name: p.name, category: p.category, stock: p.stock, status: p.status })),
                )
              }
            >
              <Download size={14} /> Export CSV
            </button>
          </div>

          {levelError && <ErrorPanel message={levelError} onRetry={loadLevels} />}

          {levelLoading ? (
            <TableSkeleton rows={6} />
          ) : !items.length ? (
            <EmptyPanel title="No inventory rows match" copy="Adjust your stock state filter or search query." />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>SKU / Product</th>
                    <th>Category</th>
                    <th>Current Stock</th>
                    <th>State</th>
                    <th>Quick Restock</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((prod) => {
                    const state = prod.stock <= 0 ? 'Out of stock' : prod.stock <= (summary.lowStockThreshold ?? 10) ? 'Low stock' : 'In stock';
                    return (
                      <tr key={prod.id}>
                        <td>
                          <div className="adm-cell-product">
                            <img className="adm-thumb" src={prod.image} alt={prod.name} />
                            <div>
                              <b>{prod.name}</b>
                              <small>{prod.sku} · {prod.unit}</small>
                            </div>
                          </div>
                        </td>
                        <td style={{ textTransform: 'capitalize' }}>{prod.category}</td>
                        <td><b style={{ fontSize: 15 }}>{prod.stock}</b></td>
                        <td><StatusBadge value={state} /></td>
                        <td>
                          <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => openAdjust(prod)}>
                            <Edit3 size={13} /> Adjust Stock
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <PaginationBar pagination={levelPagination} onPageChange={(page) => setLevelFilters((f) => ({ ...f, page }))} />
        </div>
      ) : (
        <div className="adm-card">
          <div className="adm-toolbar">
            <div className="adm-filters-row">
              <div className="adm-search">
                <Search size={15} />
                <input
                  type="search"
                  value={txFilters.q}
                  onChange={(e) => setTxFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
                  placeholder="Search SKU, order ID, reason, actor..."
                />
              </div>
              <select
                className="adm-select"
                value={txFilters.type}
                onChange={(e) => setTxFilters((f) => ({ ...f, type: e.target.value, page: 1 }))}
              >
                <option value="all">All Movement Types</option>
                <option value="manual_adjust">Manual Adjust</option>
                <option value="restock">Restock</option>
                <option value="order_deduct">Order Deduct</option>
                <option value="order_restore">Order Restore</option>
              </select>
            </div>
            <button
              type="button"
              className="adm-btn adm-btn--ghost adm-btn--sm"
              onClick={() =>
                downloadCSV(
                  'freshcart-inventory-ledger.csv',
                  txs.map((t) => ({
                    date: t.createdAt,
                    sku: t.sku,
                    type: t.type,
                    delta: t.delta,
                    previousStock: t.previousStock,
                    newStock: t.newStock,
                    reason: t.reason,
                    actor: t.actorEmail,
                  })),
                )
              }
            >
              <Download size={14} /> Export Ledger
            </button>
          </div>

          {txError && <ErrorPanel message={txError} onRetry={loadLedger} />}

          {txLoading ? (
            <TableSkeleton rows={6} />
          ) : !txs.length ? (
            <EmptyPanel title="No inventory movements recorded yet" copy="Order deductions and admin stock edits appear here automatically." />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>SKU</th>
                    <th>Type</th>
                    <th>Delta</th>
                    <th>Transition</th>
                    <th>Reason / Reference</th>
                    <th>Actor</th>
                  </tr>
                </thead>
                <tbody>
                  {txs.map((t) => (
                    <tr key={t._id}>
                      <td>{formatAdminDateTime(t.createdAt)}</td>
                      <td><b>{t.sku || t.productId}</b></td>
                      <td><StatusBadge value={t.delta >= 0 ? 'confirmed' : 'returned'} label={t.type.replace(/_/g, ' ')} /></td>
                      <td>
                        <b style={{ color: t.delta >= 0 ? '#1f6b3a' : '#b9382e' }}>
                          {t.delta >= 0 ? `+${t.delta}` : t.delta}
                        </b>
                      </td>
                      <td>{t.previousStock} {'->'} <b>{t.newStock}</b></td>
                      <td>{t.reason || t.orderId || '—'}</td>
                      <td><small>{t.actorEmail || 'system'}</small></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <PaginationBar pagination={txPagination} onPageChange={(page) => setTxFilters((f) => ({ ...f, page }))} />
        </div>
      )}

      <ModalShell
        open={Boolean(adjustTarget)}
        title={`Adjust Stock — ${adjustTarget?.name}`}
        subtitle={`SKU: ${adjustTarget?.sku} · Current stock: ${adjustTarget?.stock}`}
        onClose={() => setAdjustTarget(null)}
      >
        <form onSubmit={handleSaveStock} style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[5, 10, 25, 50].map((delta) => (
              <button
                key={delta}
                type="button"
                className="adm-btn adm-btn--ghost adm-btn--sm"
                onClick={() => setNewStock((v) => Math.max(0, Number(v) + delta))}
              >
                +{delta} units
              </button>
            ))}
          </div>
          <label className="adm-field">
            <span>New Exact Stock Quantity *</span>
            <input type="number" min="0" required className="adm-input" value={newStock} onChange={(e) => setNewStock(e.target.value)} />
          </label>
          <label className="adm-field">
            <span>Adjustment Reason *</span>
            <input required className="adm-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Restock batch, damaged units, audit..." />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setAdjustTarget(null)}>Cancel</button>
            <button type="submit" className="adm-btn adm-btn--primary" disabled={saving}>
              {saving ? 'Updating…' : 'Update Stock & Log'}
            </button>
          </div>
        </form>
      </ModalShell>
    </>
  );
}

