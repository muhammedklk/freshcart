import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import {
  EmptyPanel,
  ErrorPanel,
  PaginationBar,
  StatusBadge,
  TableSkeleton,
  formatAdminDateTime,
} from '../components/AdminUI';

export default function AdminNotificationsPage() {
  const { notify, setUnreadAlerts } = useAdmin();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [filters, setFilters] = useState({ audience: 'admin', type: 'all', read: 'all', page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.listNotifications({
        audience: filters.audience,
        type: filters.type,
        read: filters.read === 'all' ? undefined : filters.read,
        page: filters.page,
        limit: 25,
      });
      setItems(res?.data?.items || []);
      if (res?.data?.unreadCount !== undefined) {
        setUnreadAlerts(res.data.unreadCount);
      }
      setPagination(res?.pagination || null);
    } catch (err) {
      setError(err?.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [filters, setUnreadAlerts]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    try {
      await adminService.markNotificationRead(id);
      loadNotifications();
    } catch (err) {
      notify(err?.message || 'Could not update alert.', 'danger');
    }
  };

  const handleMarkAll = async () => {
    try {
      await adminService.markAllNotificationsRead();
      notify('All notifications marked read');
      loadNotifications();
    } catch (err) {
      notify(err?.message || 'Action failed.', 'danger');
    }
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Operational Alerts & Logs</h1>
          <p>Monitor new order alerts, low-stock warnings, return requests, and payment events.</p>
        </div>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={handleMarkAll}>
          <CheckCheck size={15} /> Mark All Read
        </button>
      </div>

      <div className="adm-card">
        <div className="adm-toolbar">
          <div className="adm-filters-row">
            <select className="adm-select" value={filters.audience} onChange={(e) => setFilters((f) => ({ ...f, audience: e.target.value, page: 1 }))}>
              <option value="admin">Admin Alerts</option>
              <option value="all">All Audiences</option>
              <option value="customer">Customer Notices</option>
            </select>
            <select className="adm-select" value={filters.type} onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value, page: 1 }))}>
              <option value="all">All Alert Types</option>
              <option value="new_order">New Orders</option>
              <option value="low_stock">Low Stock</option>
              <option value="payment_failed">Payment Failed</option>
              <option value="return_requested">Return Requested</option>
              <option value="order_status">Order Updates</option>
            </select>
            <select className="adm-select" value={filters.read} onChange={(e) => setFilters((f) => ({ ...f, read: e.target.value, page: 1 }))}>
              <option value="all">All</option>
              <option value="false">Unread Only</option>
              <option value="true">Read</option>
            </select>
          </div>
        </div>

        {error && <ErrorPanel message={error} onRetry={loadNotifications} />}

        {loading ? (
          <TableSkeleton rows={5} />
        ) : !items.length ? (
          <EmptyPanel title="No alerts to display" copy="Operational notifications appear here when orders or inventory change." />
        ) : (
          <div className="adm-rank-list">
            {items.map((note) => (
              <div
                key={note._id}
                className="adm-rank-row"
                style={{ background: note.read ? '#fff' : '#f1f7ee', borderColor: note.read ? '#e4e9e0' : '#c6ddc1' }}
              >
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <span style={{ width: 34, height: 34, borderRadius: 9, background: '#ecf3ea', color: '#2e6b43', display: 'grid', placeItems: 'center', flex: '0 0 auto' }}>
                    <Bell size={16} />
                  </span>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <b style={{ fontSize: 13 }}>{note.title}</b>
                      <StatusBadge value={note.read ? 'inactive' : 'confirmed'} label={note.read ? 'Read' : 'Unread'} />
                      <small style={{ color: '#6c776b' }}>{formatAdminDateTime(note.createdAt)}</small>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: '#495449' }}>{note.message}</p>
                  </div>
                </div>
                {!note.read && (
                  <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => handleMarkRead(note._id)}>
                    <Check size={13} /> Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <PaginationBar pagination={pagination} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </div>
    </>
  );
}

