import React, { useCallback, useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { adminService } from '../../services/adminService';
import {
  EmptyPanel,
  ErrorPanel,
  PaginationBar,
  StatusBadge,
  TableSkeleton,
  downloadCSV,
  formatAdminDateTime,
} from '../components/AdminUI';

export default function AdminActivityLogsPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [filters, setFilters] = useState({ q: '', entity: 'all', page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.listActivityLogs({ ...filters, limit: 30 });
      setItems(res?.data || []);
      setPagination(res?.pagination || null);
    } catch (err) {
      setError(err?.message || 'Unable to load activity logs.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Admin Activity Audit</h1>
          <p>Immutable log of catalog edits, status updates, refunds, permission changes, and settings updates.</p>
        </div>
        <button
          type="button"
          className="adm-btn adm-btn--ghost"
          onClick={() =>
            downloadCSV(
              'freshcart-admin-audit.csv',
              items.map((l) => ({
                timestamp: l.createdAt,
                adminName: l.adminName,
                adminEmail: l.adminEmail,
                action: l.action,
                entity: l.entity,
                entityId: l.entityId,
                summary: l.summary,
              })),
            )
          }
        >
          <Download size={15} /> Export Audit CSV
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
                placeholder="Search action summary, admin email, entity ID..."
              />
            </div>

            <select
              className="adm-select"
              value={filters.entity}
              onChange={(e) => setFilters((f) => ({ ...f, entity: e.target.value, page: 1 }))}
            >
              <option value="all">All Entities</option>
              <option value="Product">Product</option>
              <option value="Category">Category</option>
              <option value="Brand">Brand</option>
              <option value="Order">Order</option>
              <option value="User">User / Admin</option>
              <option value="Coupon">Coupon</option>
              <option value="Banner">Banner</option>
              <option value="Review">Review</option>
              <option value="StoreSettings">Store Settings</option>
            </select>
          </div>
        </div>

        {error && <ErrorPanel message={error} onRetry={loadLogs} />}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : !items.length ? (
          <EmptyPanel title="No audit events found" copy="Admin actions are recorded automatically here." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Administrator</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Summary</th>
                </tr>
              </thead>
              <tbody>
                {items.map((log) => (
                  <tr key={log.id || log._id}>
                    <td>{formatAdminDateTime(log.createdAt)}</td>
                    <td>
                      <div>
                        <b>{log.adminName}</b>
                        <div style={{ fontSize: 11, color: '#6c776b' }}>{log.adminEmail}</div>
                      </div>
                    </td>
                    <td><StatusBadge value="confirmed" label={log.action.replace(/_/g, ' ')} /></td>
                    <td>{log.entity}{log.entityId ? ` #${log.entityId}` : ''}</td>
                    <td>{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar pagination={pagination} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </div>
    </>
  );
}

