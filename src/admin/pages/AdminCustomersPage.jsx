import React, { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle2, Eye, MapPin, Search } from 'lucide-react';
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
  formatAdminDate,
  formatAdminINR,
} from '../components/AdminUI';

export default function AdminCustomersPage() {
  const { notify } = useAdmin();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [filters, setFilters] = useState({ q: '', status: 'all', page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [statusTarget, setStatusTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.listCustomers({ ...filters, limit: 20 });
      setItems(res?.data || []);
      setPagination(res?.pagination || null);
    } catch (err) {
      setError(err?.message || 'Unable to load customers.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const inspectCustomer = async (cust) => {
    setDetailLoading(true);
    try {
      const res = await adminService.getCustomerDetail(cust.id || cust._id);
      setDetail(res);
    } catch (err) {
      notify(err?.message || 'Unable to load customer profile.', 'danger');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!statusTarget) return;
    const nextStatus = statusTarget.status === 'suspended' ? 'active' : 'suspended';
    setBusy(true);
    try {
      await adminService.updateCustomerStatus(statusTarget.id || statusTarget._id, nextStatus);
      notify(`Customer ${statusTarget.name} marked ${nextStatus}`);
      setStatusTarget(null);
      loadCustomers();
      if (detail?.customer && (detail.customer.id || detail.customer._id) === (statusTarget.id || statusTarget._id)) {
        inspectCustomer(statusTarget);
      }
    } catch (err) {
      notify(err?.message || 'Could not update customer status.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Customer Directory</h1>
          <p>Review customer profiles, saved delivery addresses, lifetime spend, and account status.</p>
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
                placeholder="Search customer name, email, phone..."
              />
            </div>
            <select
              className="adm-select"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
            >
              <option value="all">All Accounts</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>

        {error && <ErrorPanel message={error} onRetry={loadCustomers} />}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : !items.length ? (
          <EmptyPanel title="No customers found" copy="Registered customer accounts appear here." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Orders</th>
                  <th>Total Spent</th>
                  <th>Joined</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((cust) => {
                  const id = cust.id || cust._id;
                  return (
                    <tr key={id}>
                      <td>
                        <div>
                          <b>{cust.name}</b>
                          <div style={{ fontSize: 11, color: '#6c776b' }}>{cust.email}</div>
                        </div>
                      </td>
                      <td>{cust.phone || '—'}</td>
                      <td><b>{cust.totalOrders ?? 0}</b></td>
                      <td><b>{formatAdminINR(cust.totalSpending)}</b></td>
                      <td>{formatAdminDate(cust.createdAt)}</td>
                      <td><StatusBadge value={cust.status} /></td>
                      <td>
                        <div className="adm-row-actions">
                          <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => inspectCustomer(cust)}>
                            <Eye size={13} /> Details
                          </button>
                          <button
                            type="button"
                            className={`adm-icon-btn ${cust.status === 'suspended' ? '' : 'adm-icon-btn--danger'}`}
                            title={cust.status === 'suspended' ? 'Reactivate customer' : 'Suspend customer'}
                            aria-label={cust.status === 'suspended' ? 'Reactivate customer' : 'Suspend customer'}
                            onClick={() => setStatusTarget(cust)}
                          >
                            {cust.status === 'suspended' ? <CheckCircle2 size={14} /> : <Ban size={14} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar pagination={pagination} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </div>

      <ModalShell
        open={Boolean(detail) || detailLoading}
        wide
        title={detail?.customer?.name || 'Customer Details'}
        subtitle={detail?.customer?.email || ''}
        onClose={() => setDetail(null)}
      >
        {detailLoading ? (
          <TableSkeleton rows={4} />
        ) : detail ? (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <StatusBadge value={detail.customer.status} />
                <span style={{ fontSize: 13 }}>Phone: <b>{detail.customer.phone || '—'}</b></span>
              </div>
              <div style={{ display: 'flex', gap: 14, fontSize: 13 }}>
                <span>Total Orders: <b>{detail.totalOrders}</b></span>
                <span>Lifetime Spend: <b>{formatAdminINR(detail.totalSpending)}</b></span>
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: 13, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <MapPin size={14} /> Saved Addresses ({detail.addresses?.length || 0})
              </h4>
              {detail.addresses?.length ? (
                <div className="adm-grid-2">
                  {detail.addresses.map((addr, i) => (
                    <div className="adm-card" style={{ padding: 12 }} key={addr._id || i}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <b style={{ fontSize: 13 }}>{addr.label || 'Home'}</b>
                        {addr.isDefault && <StatusBadge value="active" label="Default" />}
                      </div>
                      <div style={{ fontSize: 12, color: '#6c776b' }}>
                        {addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}<br />
                        {addr.city}, {addr.state} {addr.zip}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 12, color: '#6c776b' }}>No saved delivery addresses yet.</p>
              )}
            </div>

            <div>
              <h4 style={{ fontSize: 13, marginBottom: 8 }}>Order History ({detail.orders?.length || 0})</h4>
              {detail.orders?.length ? (
                <div className="adm-table-wrap">
                  <table className="adm-table" style={{ minWidth: 480 }}>
                    <thead>
                      <tr>
                        <th>Order ID</th>
                        <th>Date</th>
                        <th>Items</th>
                        <th>Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.orders.map((o) => (
                        <tr key={o.orderId}>
                          <td><b>{o.orderId}</b></td>
                          <td>{formatAdminDate(o.createdAt)}</td>
                          <td>{o.items?.length || 0}</td>
                          <td><b>{formatAdminINR(o.total)}</b></td>
                          <td><StatusBadge value={o.orderStatus} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyPanel title="No orders yet" copy="This customer has not completed an order." />
              )}
            </div>
          </div>
        ) : null}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        danger={statusTarget?.status !== 'suspended'}
        busy={busy}
        title={statusTarget?.status === 'suspended' ? 'Reactivate Customer' : 'Suspend Customer'}
        message={
          statusTarget?.status === 'suspended'
            ? `Restore account login and checkout access for ${statusTarget?.name}?`
            : `Suspend ${statusTarget?.name} (${statusTarget?.email})? Suspended users cannot place new orders or refresh tokens.`
        }
        confirmLabel={statusTarget?.status === 'suspended' ? 'Reactivate' : 'Suspend Account'}
        onCancel={() => setStatusTarget(null)}
        onConfirm={handleToggleStatus}
      />
    </>
  );
}

