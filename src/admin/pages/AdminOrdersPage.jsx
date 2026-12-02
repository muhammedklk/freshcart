import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Banknote, Download, Eye, Printer, RotateCcw, Search, Truck } from 'lucide-react';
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
  formatAdminDate,
  formatAdminDateTime,
  formatAdminINR,
} from '../components/AdminUI';

const ALLOWED_TRANSITIONS = {
  pending: ['confirmed', 'processing', 'preparing', 'cancelled'],
  confirmed: ['processing', 'preparing', 'packed', 'cancelled'],
  processing: ['preparing', 'packed', 'shipped', 'cancelled'],
  preparing: ['packed', 'shipped', 'out_for_delivery', 'cancelled'],
  packed: ['shipped', 'out_for_delivery', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['delivered'],
  delivered: ['returned', 'refunded'],
  returned: ['refunded'],
  cancelled: ['refunded'],
  refunded: [],
};

export default function AdminOrdersPage() {
  const { notify } = useAdmin();
  const [searchParams, setSearchParams] = useSearchParams();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    q: '',
    status: 'all',
    paymentStatus: 'all',
    range: 'all',
    page: 1,
  });

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [nextStatus, setNextStatus] = useState('');
  const [courier, setCourier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [codCollectedWithStatus, setCodCollectedWithStatus] = useState(false);
  const [codNote, setCodNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState('Cancelled by store administrator');
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('Customer refund processed by admin');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.listOrders({ ...filters, limit: 20 });
      setOrders(res?.data || []);
      setPagination(res?.pagination || null);
    } catch (err) {
      setError(err?.message || 'Unable to fetch orders.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const openOrderDetail = useCallback(async (orderId) => {
    setDetailLoading(true);
    try {
      const data = await adminService.getOrderDetail(orderId);
      setDetail(data);
      const validNext = ALLOWED_TRANSITIONS[data.orderStatus] || [];
      setNextStatus(validNext[0] || data.orderStatus);
      setCourier(data.tracking?.courier || '');
      setTrackingNumber(data.tracking?.trackingNumber || '');
      setStatusNote('');
      setCodCollectedWithStatus(false);
      setCodNote('');
      setRefundAmount(String(data.total || 0));
    } catch (err) {
      notify(err?.message || 'Could not load order details.', 'danger');
    } finally {
      setDetailLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    const requestedOrder = searchParams.get('orderId');
    if (requestedOrder) {
      openOrderDetail(requestedOrder);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, openOrderDetail]);

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    try {
      const updated = await adminService.updateOrderStatus(detail.orderId, {
        orderStatus: nextStatus,
        courier: courier.trim() || undefined,
        trackingNumber: trackingNumber.trim() || undefined,
        note: statusNote.trim() || undefined,
        codCollected:
          nextStatus === 'delivered' && detail.paymentMethod === 'cod' && detail.paymentStatus !== 'paid'
            ? codCollectedWithStatus
            : false,
        codNote: codNote.trim() || undefined,
      });
      notify(
        codCollectedWithStatus && updated.paymentStatus === 'paid'
          ? `Order ${detail.orderId} updated to ${updated.orderStatus} & COD cash marked paid`
          : `Order ${detail.orderId} updated to ${updated.orderStatus}`,
      );
      await openOrderDetail(detail.orderId);
      loadOrders();
    } catch (err) {
      notify(err?.message || 'Status transition failed.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleCollectCod = async () => {
    if (!detail) return;
    setSaving(true);
    try {
      await adminService.collectCodPayment(detail.orderId, {
        note: codNote.trim() || 'Cash received on delivery',
      });
      notify(`Confirmed ₹${detail.total} COD payment collected for ${detail.orderId}`);
      await openOrderDetail(detail.orderId);
      loadOrders();
    } catch (err) {
      notify(err?.message || 'Could not confirm COD payment.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!detail) return;
    setSaving(true);
    try {
      await adminService.cancelOrder(detail.orderId, cancelReason.trim() || 'Cancelled by administrator');
      notify(`Order ${detail.orderId} cancelled and inventory restored`);
      setCancelConfirm(false);
      await openOrderDetail(detail.orderId);
      loadOrders();
    } catch (err) {
      notify(err?.message || 'Order cancellation failed.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleReturnDecision = async (decision) => {
    if (!detail) return;
    setSaving(true);
    try {
      await adminService.reviewOrderReturn(detail.orderId, {
        decision,
        adminNote: statusNote.trim() || `Return ${decision} by admin`,
      });
      notify(`Return request ${decision} on ${detail.orderId}`);
      await openOrderDetail(detail.orderId);
      loadOrders();
    } catch (err) {
      notify(err?.message || 'Could not review return request.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleRefund = async (e) => {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    try {
      await adminService.refundOrderPayment(detail.orderId, {
        amount: refundAmount ? Number(refundAmount) : undefined,
        reason: refundReason.trim(),
      });
      notify(`Refund processed for ${detail.orderId}`);
      setRefundOpen(false);
      await openOrderDetail(detail.orderId);
      loadOrders();
    } catch (err) {
      notify(err?.message || 'Refund failed.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const validTransitions = detail ? ALLOWED_TRANSITIONS[detail.orderStatus] || [] : [];

  return (
    <>
      <div className="adm-page-head no-print">
        <div>
          <h1>Orders & Fulfillment</h1>
          <p>Process orders, update courier tracking, review returns, print invoices, and issue refunds.</p>
        </div>
        <button
          type="button"
          className="adm-btn adm-btn--ghost"
          onClick={() =>
            downloadCSV(
              'freshcart-orders.csv',
              orders.map((o) => ({
                orderId: o.orderId,
                customer: o.customer?.name,
                email: o.customer?.email,
                total: o.total,
                paymentMethod: o.paymentMethod,
                paymentStatus: o.paymentStatus,
                orderStatus: o.orderStatus,
                createdAt: o.createdAt,
              })),
            )
          }
        >
          <Download size={15} /> Export CSV
        </button>
      </div>

      <div className="adm-card no-print">
        <div className="adm-toolbar">
          <div className="adm-filters-row">
            <div className="adm-search">
              <Search size={15} />
              <input
                type="search"
                value={filters.q}
                onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
                placeholder="Search order ID, customer name, email, phone..."
              />
            </div>

            <select
              className="adm-select"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
            >
              <option value="all">All Order Statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="processing">Processing</option>
              <option value="packed">Packed</option>
              <option value="shipped">Shipped</option>
              <option value="out_for_delivery">Out for delivery</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
              <option value="returned">Returned</option>
              <option value="refunded">Refunded</option>
            </select>

            <select
              className="adm-select"
              value={filters.paymentStatus}
              onChange={(e) => setFilters((f) => ({ ...f, paymentStatus: e.target.value, page: 1 }))}
            >
              <option value="all">All Payment Statuses</option>
              <option value="pending">Pending</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>

            <select
              className="adm-select"
              value={filters.range}
              onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value, page: 1 }))}
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
          </div>
        </div>

        {error && <ErrorPanel message={error} onRetry={loadOrders} />}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : !orders.length ? (
          <EmptyPanel title="No orders found" copy="Customer orders matching your filter criteria appear here." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Order Status</th>
                  <th>Date</th>
                  <th>Manage</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((ord) => (
                  <tr key={ord.orderId}>
                    <td><b>{ord.orderId}</b></td>
                    <td>
                      <div>
                        <b>{ord.customer?.name || 'Customer'}</b>
                        <div style={{ fontSize: 11, color: '#6c776b' }}>{ord.customer?.email || ord.customer?.phone}</div>
                      </div>
                    </td>
                    <td>{ord.items?.length || 0}</td>
                    <td><b>{formatAdminINR(ord.total)}</b></td>
                    <td>
                      <div style={{ display: 'grid', gap: 3 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>{ord.paymentMethod}</span>
                        <StatusBadge value={ord.paymentStatus} />
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        <StatusBadge value={ord.orderStatus} />
                        {ord.returnRequest?.status === 'requested' && <StatusBadge value="requested" label="Return req" />}
                      </div>
                    </td>
                    <td>{formatAdminDate(ord.createdAt)}</td>
                    <td>
                      <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => openOrderDetail(ord.orderId)}>
                        <Eye size={14} /> Manage
                      </button>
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
        open={Boolean(detail) || detailLoading}
        wide
        title={detail ? `Order ${detail.orderId}` : 'Loading Order…'}
        subtitle={detail ? `Placed ${formatAdminDateTime(detail.createdAt)} · ${detail.deliverySlot || 'Standard Delivery'}` : ''}
        onClose={() => setDetail(null)}
      >
        {detailLoading ? (
          <TableSkeleton rows={4} />
        ) : detail ? (
          <div className="adm-invoice-stack">
            <div className="adm-print-only">
              <div>
                <b style={{ fontSize: 15, color: '#204d31' }}>FreshCart — Order Invoice</b>
                <div>Order ID: <b>{detail.orderId}</b></div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div>Method: <b style={{ textTransform: 'uppercase' }}>{detail.paymentMethod}</b></div>
                <div>Payment: <b style={{ textTransform: 'uppercase' }}>{detail.paymentStatus}</b></div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <StatusBadge value={detail.orderStatus} />
                <StatusBadge value={detail.paymentStatus} label={`Payment: ${detail.paymentStatus}`} />
                <span style={{ fontSize: 12, color: '#6c776b', textTransform: 'uppercase', fontWeight: 700 }}>{detail.paymentMethod}</span>
              </div>
              <div className="adm-row-actions no-print">
                <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => window.print()}>
                  <Printer size={14} /> Print Invoice
                </button>
                {detail.paymentStatus === 'paid' && !['refunded'].includes(detail.orderStatus) && (
                  <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setRefundOpen(true)}>
                    <RotateCcw size={14} /> Issue Refund
                  </button>
                )}
              </div>
            </div>

            <div className="adm-grid-2">
              <div className="adm-card" style={{ padding: 14 }}>
                <h4 style={{ fontSize: 13, marginBottom: 6 }}>Customer</h4>
                <div style={{ fontSize: 13 }}>
                  <b>{detail.customer?.name}</b>
                  <div>{detail.customer?.email}</div>
                  <div>{detail.customer?.phone || '—'}</div>
                </div>
              </div>
              <div className="adm-card" style={{ padding: 14 }}>
                <h4 style={{ fontSize: 13, marginBottom: 6 }}>Shipping Address</h4>
                <div style={{ fontSize: 13 }}>
                  {detail.shippingAddress ? (
                    <>
                      <div>{detail.shippingAddress.street}</div>
                      <div>{detail.shippingAddress.city}, {detail.shippingAddress.state} {detail.shippingAddress.pin}</div>
                      {detail.shippingAddress.instructions && (
                        <small style={{ color: '#6c776b' }}>Note: {detail.shippingAddress.instructions}</small>
                      )}
                    </>
                  ) : (
                    <div>{detail.address || '—'}</div>
                  )}
                </div>
              </div>
            </div>

            <div className="adm-table-wrap">
              <table className="adm-table" style={{ minWidth: 500 }}>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Qty</th>
                    <th>Unit Price</th>
                    <th>Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail.items || []).map((item, idx) => (
                    <tr key={idx}>
                      <td>
                        <div className="adm-cell-product">
                          {item.image && <img className="adm-thumb" src={item.image} alt={item.name} />}
                          <div>
                            <b>{item.name}</b>
                            <small>{item.unit || item.variantLabel || item.sku}</small>
                          </div>
                        </div>
                      </td>
                      <td>{item.quantity}</td>
                      <td>{formatAdminINR(item.price ?? item.unitPrice)}</td>
                      <td><b>{formatAdminINR(item.lineTotal ?? (item.price || 0) * (item.quantity || 1))}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="adm-invoice-totals">
              <div className="adm-invoice-totals__row"><span>Subtotal</span><b>{formatAdminINR(detail.subtotal)}</b></div>
              {detail.autoDiscount > 0 && (
                <div className="adm-invoice-totals__row"><span>Offer Discount</span><b>-{formatAdminINR(detail.autoDiscount)}</b></div>
              )}
              {detail.couponDiscount > 0 && (
                <div className="adm-invoice-totals__row"><span>Coupon ({detail.couponCode})</span><b>-{formatAdminINR(detail.couponDiscount)}</b></div>
              )}
              <div className="adm-invoice-totals__row"><span>Tax ({detail.taxRate ?? 0}%)</span><b>{formatAdminINR(detail.taxAmount)}</b></div>
              <div className="adm-invoice-totals__row"><span>Delivery Fee</span><b>{detail.deliveryFee ? formatAdminINR(detail.deliveryFee) : 'FREE'}</b></div>
              <div className="adm-invoice-totals__row adm-invoice-totals__grand">
                <span>{detail.paymentStatus === 'paid' ? 'Total Paid' : detail.paymentMethod === 'cod' ? 'Total Due (COD)' : 'Total Paid/Due'}</span>
                <b>{formatAdminINR(detail.total)}</b>
              </div>
            </div>

            {detail.paymentMethod === 'cod' && detail.paymentStatus !== 'paid' && !['cancelled', 'refunded'].includes(detail.orderStatus) && (
              <div className="adm-cod-box no-print">
                <div className="adm-cod-box__head">
                  <div>
                    <h4 style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Banknote size={16} /> Cash on Delivery Payment Pending ({formatAdminINR(detail.total)})
                    </h4>
                    <small style={{ color: '#6c776b' }}>
                      Confirm here once the customer hands cash to the delivery partner to mark this order as Paid and log the payment ledger entry.
                    </small>
                  </div>
                </div>
                <div className="adm-cod-box__controls">
                  <input
                    className="adm-input"
                    value={codNote}
                    onChange={(e) => setCodNote(e.target.value)}
                    placeholder="Optional note (e.g. Cash collected by rider Ramesh)"
                  />
                  <button type="button" className="adm-btn adm-btn--primary adm-btn--sm" disabled={saving} onClick={handleCollectCod}>
                    <Banknote size={14} /> Confirm Cash Collected ({formatAdminINR(detail.total)})
                  </button>
                </div>
              </div>
            )}

            {detail.returnRequest?.status === 'requested' && (
              <div className="adm-card no-print" style={{ background: '#fff9eb', borderColor: '#f3d9a4' }}>
                <h4 style={{ fontSize: 14, marginBottom: 6 }}>Pending Return Request</h4>
                <p style={{ margin: '0 0 10px', fontSize: 13 }}>Reason: {detail.returnRequest.reason}</p>
                <div className="adm-row-actions">
                  <button type="button" className="adm-btn adm-btn--primary adm-btn--sm" disabled={saving} onClick={() => handleReturnDecision('approved')}>
                    Approve Return & Restore Stock
                  </button>
                  <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" disabled={saving} onClick={() => handleReturnDecision('rejected')}>
                    Reject Return
                  </button>
                </div>
              </div>
            )}

            {validTransitions.length > 0 && (
              <form className="adm-card no-print" onSubmit={handleUpdateStatus} style={{ display: 'grid', gap: 10 }}>
                <h4 style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Truck size={15} /> Update Fulfillment Status & Tracking
                </h4>
                <div className="adm-form-grid">
                  <label className="adm-field">
                    <span>Next Order Status</span>
                    <select className="adm-input" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                      {validTransitions.map((st) => (
                        <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>
                      ))}
                    </select>
                  </label>
                  <label className="adm-field">
                    <span>Courier Partner</span>
                    <input className="adm-input" value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="FreshCart Express" />
                  </label>
                  <label className="adm-field">
                    <span>Tracking Number</span>
                    <input className="adm-input" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} placeholder="TRK-..." />
                  </label>
                  <label className="adm-field">
                    <span>Internal / Timeline Note</span>
                    <input className="adm-input" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder="Packed in chilled crate" />
                  </label>
                </div>
                {nextStatus === 'delivered' && detail.paymentMethod === 'cod' && detail.paymentStatus !== 'paid' && (
                  <label className="adm-check">
                    <input
                      type="checkbox"
                      checked={codCollectedWithStatus}
                      onChange={(e) => setCodCollectedWithStatus(e.target.checked)}
                    />
                    <span>Cash on Delivery payment collected from customer ({formatAdminINR(detail.total)})</span>
                  </label>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  {validTransitions.includes('cancelled') ? (
                    <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => setCancelConfirm(true)}>
                      Cancel Order
                    </button>
                  ) : <span />}
                  <button type="submit" className="adm-btn adm-btn--primary adm-btn--sm" disabled={saving}>
                    {saving ? 'Updating…' : 'Save Status Update'}
                  </button>
                </div>
              </form>
            )}

            {(detail.tracking?.timeline || detail.timeline)?.length > 0 && (
              <div>
                <h4 style={{ fontSize: 13, marginBottom: 8 }}>Order Timeline</h4>
                <div className="adm-rank-list">
                  {(detail.tracking?.timeline || detail.timeline).map((step, i) => (
                    <div className="adm-rank-row" key={i}>
                      <div>
                        <StatusBadge value={step.status} />
                        <span style={{ marginLeft: 8, fontSize: 13 }}>{step.note || step.label || 'Status updated'}</span>
                      </div>
                      <small style={{ color: '#6c776b' }}>{formatAdminDateTime(step.timestamp || step.at)}</small>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </ModalShell>

      <ModalShell open={cancelConfirm} title={`Cancel Order ${detail?.orderId}`} onClose={() => setCancelConfirm(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleCancelOrder();
          }}
          style={{ display: 'grid', gap: 12 }}
        >
          <p style={{ margin: 0, fontSize: 13, color: '#6c776b' }}>
            Cancelling restores all order items back into product stock automatically.
          </p>
          <label className="adm-field">
            <span>Cancellation Reason *</span>
            <input required className="adm-input" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setCancelConfirm(false)}>Keep Order</button>
            <button type="submit" className="adm-btn adm-btn--danger" disabled={saving}>
              {saving ? 'Cancelling…' : 'Cancel Order'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell open={refundOpen} title={`Issue Refund — ${detail?.orderId}`} onClose={() => setRefundOpen(false)}>
        <form onSubmit={handleRefund} style={{ display: 'grid', gap: 12 }}>
          <label className="adm-field">
            <span>Refund Amount (INR)</span>
            <input type="number" min="1" max={detail?.total} step="0.01" className="adm-input" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
          </label>
          <label className="adm-field">
            <span>Refund Reason *</span>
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

