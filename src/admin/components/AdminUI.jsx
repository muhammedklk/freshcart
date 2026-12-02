import React from 'react';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react';

export function formatAdminINR(value = 0) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value) || 0);
}

export function formatAdminDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatAdminDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function downloadCSV(filename, rows = []) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const BADGE_TONE = {
  active: 'is-success',
  approved: 'is-success',
  paid: 'is-success',
  captured: 'is-success',
  delivered: 'is-success',
  completed: 'is-success',
  sent: 'is-success',
  'In stock': 'is-success',

  confirmed: 'is-info',
  processing: 'is-info',
  preparing: 'is-info',
  packed: 'is-info',
  shipped: 'is-info',
  out_for_delivery: 'is-info',

  pending: 'is-warn',
  draft: 'is-warn',
  requested: 'is-warn',
  queued_fallback: 'is-warn',
  'Low stock': 'is-warn',
  partially_refunded: 'is-warn',

  inactive: 'is-muted',
  refunded: 'is-muted',
  returned: 'is-muted',

  cancelled: 'is-danger',
  suspended: 'is-danger',
  rejected: 'is-danger',
  failed: 'is-danger',
  'Out of stock': 'is-danger',
};

export function StatusBadge({ value, label }) {
  const tone = BADGE_TONE[value] || 'is-muted';
  return <span className={`adm-badge ${tone}`}>{label || String(value || '—').replace(/_/g, ' ')}</span>;
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'default' }) {
  return (
    <article className={`adm-stat adm-stat--${tone}`}>
      <div className="adm-stat__head">
        <span>{label}</span>
        {Icon && (
          <i className="adm-stat__icon">
            <Icon size={17} />
          </i>
        )}
      </div>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </article>
  );
}

export function EmptyPanel({ title = 'Nothing to show yet', copy = 'Try clearing filters or adding a new record.', action }) {
  return (
    <div className="adm-empty">
      <span><Inbox size={26} /></span>
      <h4>{title}</h4>
      <p>{copy}</p>
      {action}
    </div>
  );
}

export function ErrorPanel({ message, onRetry }) {
  return (
    <div className="adm-error-box" role="alert">
      <AlertTriangle size={18} />
      <div>
        <b>Could not load data</b>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div className="adm-skeleton">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="adm-skeleton__row" />
      ))}
    </div>
  );
}

export function PaginationBar({ pagination, onPageChange }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total, limit } = pagination;
  const start = (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);
  return (
    <div className="adm-pagination">
      <span>Showing {start}–{end} of {total}</span>
      <div>
        <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft size={15} /> Prev
        </button>
        <b>Page {page} / {totalPages}</b>
        <button type="button" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger = false, busy = false, onCancel, onConfirm }) {
  if (!open) return null;
  return (
    <div className="adm-modal-wrap" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="adm-modal-scrim" onClick={onCancel} aria-label="Close confirmation" />
      <div className="adm-confirm">
        <div className="adm-confirm__head">
          <h4>{title}</h4>
          <button type="button" className="adm-icon-btn" onClick={onCancel} aria-label="Close"><X size={16} /></button>
        </div>
        <p>{message}</p>
        <div className="adm-confirm__actions">
          <button type="button" className="adm-btn adm-btn--ghost" onClick={onCancel} disabled={busy}>Cancel</button>
          <button
            type="button"
            className={`adm-btn ${danger ? 'adm-btn--danger' : 'adm-btn--primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ModalShell({ open, title, subtitle, wide = false, onClose, children }) {
  if (!open) return null;
  return (
    <div className="adm-modal-wrap" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="adm-modal-scrim" onClick={onClose} aria-label="Close modal" />
      <div className={`adm-modal ${wide ? 'adm-modal--wide' : ''}`}>
        <div className="adm-modal__head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Close modal"><X size={18} /></button>
        </div>
        <div className="adm-modal__body">{children}</div>
      </div>
    </div>
  );
}

export function RevenueChart({ series = [] }) {
  if (!series.length) {
    return <div className="adm-chart-empty">No completed orders in this selected date range yet.</div>;
  }
  const maxRev = Math.max(...series.map((d) => d.revenue), 1);
  return (
    <div className="adm-bar-chart" aria-label="Revenue overview chart">
      {series.slice(-14).map((item) => {
        const pct = Math.max(8, Math.round((item.revenue / maxRev) * 100));
        return (
          <div className="adm-bar-col" key={item.date} title={`${item.date}: ${formatAdminINR(item.revenue)} (${item.orders} orders)`}>
            <span className="adm-bar-col__val">{formatAdminINR(item.revenue)}</span>
            <div className="adm-bar-col__track">
              <div className="adm-bar-col__fill" style={{ height: `${pct}%` }} />
            </div>
            <small>{item.date.slice(5)}</small>
          </div>
        );
      })}
    </div>
  );
}

export function AdminToast({ toast }) {
  if (!toast) return null;
  return (
    <div className={`adm-toast adm-toast--${toast.type}`} role="status" aria-live="polite">
      <Check size={16} />
      <span>{toast.message}</span>
    </div>
  );
}

