import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, RotateCcw, Search } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import {
  EmptyPanel,
  ErrorPanel,
  ModalShell,
  PaginationBar,
  StatusBadge,
  TableSkeleton,
  downloadCSV,
  formatAdminDateTime,
  formatAdminINR,
} from '../components/AdminUI';

export default function AdminPaymentsPage() {
  const { notify } = useAdmin();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [filters, setFilters] = useState({ q: '', status: 'all', provider: 'all', page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [inspectTx, setInspectTx] = useState(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('Refund approved by finance team');
  const [saving, setSaving] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.listPayments({ ...filters, limit: 20 });
      setItems(res?.data || []);
      setPagination(res?.pagination || null);
    } catch (err) {
      setError(err?.message || 'Unable to fetch payment transactions.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleOpenRefund = (tx) => {
    setInspectTx(tx);
    setRefundAmount(String(tx.amount || 0));
    setRefundReason('Refund approved by administrator');
    setRefundOpen(true);
  };

  const handleSubmitRefund = async (e) => {
    e.preventDefault();
    if (!inspectTx) return;
    setSaving(true);
    try {
      await adminService.refundOrderPayment(inspectTx.orderId, {
        amount: refundAmount ? Number(refundAmount) : undefined,
        reason: refundReason.trim(),
      });
      notify(`Refund executed for ${inspectTx.orderId}`);
      setRefundOpen(false);
      setInspectTx(null);
      loadPayments();
    } catch (err) {
      notify(err?.message || 'Refund processing failed.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Payments & Refunds</h1>
          <p>Inspect Razorpay, COD, and UPI ledger records, failures, and refund execution.</p>
        </div>
        <button
          type="button"
          className="adm-btn adm-btn--ghost"
          onClick={() =>
            downloadCSV(
              'freshcart-payments.csv',
              items.map((p) => ({
                orderId: p.orderId,
                provider: p.provider,
                providerPaymentId: p.providerPaymentId,
                amount: p.amount,
                status: p.status,
                refundedAmount: p.refundedAmount || 0,
                createdAt: p.createdAt,
              })),
            )
          }
        >
          <Download size={15} /> Export CSV
        </button>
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
                placeholder="Search order ID or payment reference..."
              />
            </div>

            <select
              className="adm-select"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
            >
              <option value="all">All Payment Statuses</option>
              <option value="captured">Captured</option>
              <option value="created">Pending / Created</option>
              <option value="failed">Failed</option>
              <option value="partially_refunded">Partially Refunded</option>
              <option value="refunded">Refunded</option>
            </select>

            <select
              className="adm-select"
              value={filters.provider}
              onChange={(e) => setFilters((f) => ({ ...f, provider: e.target.value, page: 1 }))}
            >
              <option value="all">All Providers</option>
              <option value="cod">Cash on Delivery</option>
              <option value="razorpay">Razorpay</option>
              <option value="upi_demo">UPI</option>
              <option value="card_demo">Card</option>
            </select>
          </div>
        </div>

        {error && <ErrorPanel message={error} onRetry={loadPayments} />}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : !items.length ? (
          <EmptyPanel title="No payment transactions found" copy="Transactions log here automatically when customers place orders." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Customer</th>
                  <th>Provider / Ref</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Timestamp</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((tx) => (
                  <tr key={tx._id}>
                    <td><b>{tx.orderId}</b></td>
                    <td>
                      <div>
                        <b>{tx.user?.name || 'Customer'}</b>
                        <div style={{ fontSize: 11, color: '#6c776b' }}>{tx.user?.email || '—'}</div>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: 12 }}>
                        <b style={{ textTransform: 'uppercase' }}>{tx.provider}</b>
                        <div style={{ color: '#6c776b', fontSize: 11 }}>{tx.providerPaymentId || tx.providerOrderId || '—'}</div>
                      </div>
                    </td>
                    <td>
                      <b>{formatAdminINR(tx.amount)}</b>
                      {tx.refundedAmount > 0 && (
                        <div style={{ fontSize: 11, color: '#b9382e' }}>Refunded {formatAdminINR(tx.refundedAmount)}</div>
                      )}
                    </td>
                    <td><StatusBadge value={tx.status} /></td>
                    <td>{formatAdminDateTime(tx.createdAt)}</td>
                    <td>
                      <div className="adm-row-actions">
                        <button type="button" className="adm-icon-btn" onClick={() => setInspectTx(tx)} title="Inspect payment" aria-label="Inspect transaction">
                          <Eye size={14} />
                        </button>
                        {tx.status === 'captured' && (
                          <button type="button" className="adm-icon-btn" onClick={() => handleOpenRefund(tx)} title="Refund" aria-label="Issue refund">
                            <RotateCcw size={14} />
                          </button>
                        )}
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

      <ModalShell open={Boolean(inspectTx) && !refundOpen} title={`Transaction — ${inspectTx?.orderId}`} onClose={() => setInspectTx(null)}>
        {inspectTx && (
          <div style={{ display: 'grid', gap: 10, fontSize: 13 }}>
            <div className="adm-rank-row"><span>Status</span><StatusBadge value={inspectTx.status} /></div>
            <div className="adm-rank-row"><span>Provider</span><b style={{ textTransform: 'uppercase' }}>{inspectTx.provider}</b></div>
            <div className="adm-rank-row"><span>Gateway Payment ID</span><code>{inspectTx.providerPaymentId || '—'}</code></div>
            <div className="adm-rank-row"><span>Amount</span><b>{formatAdminINR(inspectTx.amount)}</b></div>
            <div className="adm-rank-row"><span>Refunded</span><b>{formatAdminINR(inspectTx.refundedAmount || 0)}</b></div>
            {inspectTx.failureReason && (
              <div className="adm-error-box"><b>Failure Reason:</b> {inspectTx.failureReason}</div>
            )}
            {inspectTx.refundReason && (
              <div className="adm-rank-row"><span>Refund Note</span><span>{inspectTx.refundReason}</span></div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              {inspectTx.status === 'captured' && (
                <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => handleOpenRefund(inspectTx)}>
                  <RotateCcw size={13} /> Issue Refund
                </button>
              )}
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setInspectTx(null)}>Close</button>
            </div>
          </div>
        )}
      </ModalShell>

      <ModalShell open={refundOpen} title={`Refund Payment — ${inspectTx?.orderId}`} onClose={() => setRefundOpen(false)}>
        <form onSubmit={handleSubmitRefund} style={{ display: 'grid', gap: 12 }}>
          <label className="adm-field">
            <span>Refund Amount (INR)</span>
            <input type="number" min="1" max={inspectTx?.amount} step="0.01" className="adm-input" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
          </label>
          <label className="adm-field">
            <span>Reason *</span>
            <input required className="adm-input" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setRefundOpen(false)}>Cancel</button>
            <button type="submit" className="adm-btn adm-btn--danger" disabled={saving}>
              {saving ? 'Processing…' : 'Confirm Refund'}
            </button>
          </div>
        </form>
      </ModalShell>
    </>
  );
}

