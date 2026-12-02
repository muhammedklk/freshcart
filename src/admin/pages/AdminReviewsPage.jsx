import React, { useCallback, useEffect, useState } from 'react';
import { Check, Search, Star, Trash2, X } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import {
  ConfirmDialog,
  EmptyPanel,
  ErrorPanel,
  PaginationBar,
  StatusBadge,
  TableSkeleton,
  formatAdminDate,
} from '../components/AdminUI';

export default function AdminReviewsPage() {
  const { notify } = useAdmin();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [filters, setFilters] = useState({ q: '', status: 'all', rating: '', page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.listReviews({ ...filters, limit: 20 });
      setItems(res?.data || []);
      setPagination(res?.pagination || null);
    } catch (err) {
      setError(err?.message || 'Unable to load reviews.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleModerate = async (rev, status) => {
    try {
      await adminService.moderateReview(rev.id, status);
      notify(`Review ${status}`);
      loadReviews();
    } catch (err) {
      notify(err?.message || 'Moderation failed.', 'danger');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await adminService.deleteReview(deleteTarget.id);
      notify('Review removed and rating recalculated');
      setDeleteTarget(null);
      loadReviews();
    } catch (err) {
      notify(err?.message || 'Could not remove review.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Review Moderation</h1>
          <p>Approve, reject, or remove product ratings and keep aggregate star scores accurate.</p>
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
                placeholder="Search customer, review comment, or product ID..."
              />
            </div>

            <select
              className="adm-select"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
            >
              <option value="all">All Moderation Statuses</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>

            <select
              className="adm-select"
              value={filters.rating}
              onChange={(e) => setFilters((f) => ({ ...f, rating: e.target.value, page: 1 }))}
            >
              <option value="">All Ratings</option>
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>{r} Stars</option>
              ))}
            </select>
          </div>
        </div>

        {error && <ErrorPanel message={error} onRetry={loadReviews} />}

        {loading ? (
          <TableSkeleton rows={5} />
        ) : !items.length ? (
          <EmptyPanel title="No reviews found" copy="Submitted customer product reviews appear here." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Customer</th>
                  <th>Rating</th>
                  <th>Comment</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((rev) => (
                  <tr key={rev.id}>
                    <td>
                      <div className="adm-cell-product">
                        {rev.product?.image && <img className="adm-thumb" src={rev.product.image} alt={rev.product.name} />}
                        <div>
                          <b>{rev.product?.name || rev.productId}</b>
                          <small>{rev.productId}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <b>{rev.author}</b>
                      {rev.verifiedPurchase && <div style={{ fontSize: 10, color: '#2e6b43', fontWeight: 700 }}>Verified Buyer</div>}
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 800 }}>
                        <Star size={13} fill="#e69d2c" color="#e69d2c" /> {rev.rating}
                      </span>
                    </td>
                    <td style={{ maxWidth: 280 }}>{rev.comment}</td>
                    <td>{formatAdminDate(rev.createdAt)}</td>
                    <td><StatusBadge value={rev.status} /></td>
                    <td>
                      <div className="adm-row-actions">
                        {rev.status !== 'approved' && (
                          <button type="button" className="adm-icon-btn" onClick={() => handleModerate(rev, 'approved')} title="Approve review" aria-label="Approve review">
                            <Check size={14} />
                          </button>
                        )}
                        {rev.status !== 'rejected' && (
                          <button type="button" className="adm-icon-btn" onClick={() => handleModerate(rev, 'rejected')} title="Reject review" aria-label="Reject review">
                            <X size={14} />
                          </button>
                        )}
                        <button type="button" className="adm-icon-btn adm-icon-btn--danger" onClick={() => setDeleteTarget(rev)} title="Delete review" aria-label="Delete review">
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        busy={busy}
        title="Delete Review"
        message={`Permanently remove review by ${deleteTarget?.author}? Product ratings will recalculate automatically.`}
        confirmLabel="Delete Review"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </>
  );
}

