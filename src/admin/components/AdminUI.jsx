import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react';

const ADM_EASE = [0.22, 1, 0.36, 1];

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

export function StatCard({ label, value, hint, icon: Icon, tone = 'default', index = 0 }) {
  const reduce = useReducedMotion();
  return (
    <motion.article
      className={`adm-stat adm-stat--${tone}`}
      initial={reduce ? false : { opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.32), ease: ADM_EASE }}
      whileHover={reduce ? undefined : { y: -3, transition: { duration: 0.18, ease: 'easeOut' } }}
      whileTap={reduce ? undefined : { scale: 0.99 }}
    >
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
    </motion.article>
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
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <div className="adm-modal-wrap" role="dialog" aria-modal="true" aria-label={title}>
          <motion.button
            type="button"
            className="adm-modal-scrim"
            onClick={onCancel}
            aria-label="Close confirmation"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
          />
          <motion.div
            className="adm-confirm"
            initial={reduce ? false : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.22, ease: ADM_EASE }}
          >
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
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ModalShell({ open, title, subtitle, wide = false, onClose, children }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <div className="adm-modal-wrap" role="dialog" aria-modal="true" aria-label={title}>
          <motion.button
            type="button"
            className="adm-modal-scrim"
            onClick={onClose}
            aria-label="Close modal"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
          />
          <motion.div
            className={`adm-modal ${wide ? 'adm-modal--wide' : ''}`}
            initial={reduce ? false : { opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.24, ease: ADM_EASE }}
          >
            <div className="adm-modal__head">
              <div>
                <h3>{title}</h3>
                {subtitle && <p>{subtitle}</p>}
              </div>
              <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Close modal"><X size={18} /></button>
            </div>
            <div className="adm-modal__body">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

const RANGE_LABELS = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': 'Last 7 days',
  '30d': 'Last 14 days',
  this_month: 'This month',
  last_month: 'Last month',
  custom: 'Custom window',
  all: 'Recent timeline',
};

export function RevenueChart({ series = [], range = '30d' }) {
  const reduce = useReducedMotion();
  const scrollRef = useRef(null);
  const visible = series.slice(-14);
  const maxRev = Math.max(...visible.map((d) => Number(d.revenue) || 0), 0);
  const scaleMax = Math.max(maxRev, 1);
  const totalRevenue = visible.reduce((sum, d) => sum + (Number(d.revenue) || 0), 0);
  const totalOrders = visible.reduce((sum, d) => sum + (Number(d.orders) || 0), 0);
  const activeDays = visible.filter((d) => (Number(d.revenue) || 0) > 0);
  const peakDay = activeDays.reduce((best, d) => (!best || d.revenue > best.revenue ? d : best), null);
  const midTick = Math.round(scaleMax / 2);
  const isSingleDay = visible.length === 1;
  const windowLabel = series.length > 14 ? 'Last 14 days' : (RANGE_LABELS[range] || `${visible.length} days`);
  const avgOrderVal = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
  const activeDailyAvg = activeDays.length > 0 ? Math.round(totalRevenue / activeDays.length) : 0;

  useEffect(() => {
    const el = scrollRef.current;
    if (el && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [series]);

  if (!series.length) {
    return <div className="adm-chart-empty">No completed orders in this selected date range yet.</div>;
  }

  return (
    <div className="adm-chart-wrap" aria-label="Revenue overview chart">
      <div className="adm-chart-summary">
        <motion.div
          className="adm-chart-pill"
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.04, ease: ADM_EASE }}
        >
          <span>{windowLabel}</span>
          <b>{formatAdminINR(totalRevenue)}</b>
        </motion.div>
        <motion.div
          className="adm-chart-pill"
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.09, ease: ADM_EASE }}
        >
          <span>Velocity</span>
          <b>{totalOrders} {totalOrders === 1 ? 'order' : 'orders'} · {activeDays.length} active {activeDays.length === 1 ? 'day' : 'days'}</b>
        </motion.div>
        {peakDay && (
          <motion.div
            className="adm-chart-pill"
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.14, ease: ADM_EASE }}
          >
            <span>Peak day</span>
            <b>{peakDay.date.slice(5)} ({formatAdminINR(peakDay.revenue)})</b>
          </motion.div>
        )}
      </div>

      <div className="adm-chart-frame">
        <div className="adm-chart-yaxis" aria-hidden="true">
          <span>{formatAdminINR(scaleMax)}</span>
          <span>{formatAdminINR(midTick)}</span>
          <span>₹0</span>
        </div>

        <div className="adm-bar-chart-scroll" ref={scrollRef}>
          <div className={`adm-bar-chart ${isSingleDay ? 'adm-bar-chart--single' : ''}`}>
            {visible.map((item, idx) => {
              const rev = Number(item.revenue) || 0;
              const orders = Number(item.orders) || 0;
              const hasSales = rev > 0;
              const pct = hasSales ? Math.max(6, Math.round((rev / scaleMax) * 100)) : 0;
              const prevHasSales = idx > 0 && Number(visible[idx - 1]?.revenue || 0) > 0;
              const nextHasSales = idx < visible.length - 1 && Number(visible[idx + 1]?.revenue || 0) > 0;
              const showDateLabel = isSingleDay
                || hasSales
                || visible.length <= 7
                || (idx === 0 && !nextHasSales)
                || (idx === visible.length - 1 && !prevHasSales)
                || (idx % 2 === 0 && idx < visible.length - 1 && !prevHasSales && !nextHasSales);
              const edgeClass = idx === visible.length - 1 ? 'is-edge-right' : idx === 0 ? 'is-edge-left' : '';

              return (
                <div
                  className={`adm-bar-col ${hasSales ? 'is-active' : 'is-empty'} ${edgeClass}`}
                  key={`${range}-${item.date}`}
                  tabIndex={0}
                  aria-label={`${item.date}: ${formatAdminINR(rev)} (${orders} ${orders === 1 ? 'order' : 'orders'})`}
                  title={`${item.date}: ${formatAdminINR(rev)} (${orders} ${orders === 1 ? 'order' : 'orders'})`}
                >
                  <div className="adm-bar-tooltip" role="tooltip">
                    <b>{item.date.slice(5)}</b>
                    <span>{formatAdminINR(rev)}</span>
                    <small>{orders} {orders === 1 ? 'order' : 'orders'}</small>
                  </div>
                  <motion.span
                    className="adm-bar-col__val"
                    initial={reduce ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: hasSales ? 1 : 0, y: 0 }}
                    transition={{ duration: 0.25, delay: hasSales ? 0.2 + idx * 0.028 : 0, ease: ADM_EASE }}
                  >
                    {hasSales ? formatAdminINR(rev) : ''}
                  </motion.span>
                  <div className="adm-bar-col__track">
                    {hasSales ? (
                      <motion.div
                        className="adm-bar-col__fill"
                        initial={reduce ? false : { height: '0%', opacity: 0.45 }}
                        animate={{ height: `${pct}%`, opacity: 1 }}
                        transition={{ duration: 0.52, delay: 0.06 + idx * 0.028, ease: ADM_EASE }}
                      />
                    ) : (
                      <motion.div
                        className="adm-bar-col__fill is-zero"
                        initial={reduce ? false : { scaleX: 0.3, opacity: 0 }}
                        animate={{ scaleX: 1, opacity: 1 }}
                        transition={{ duration: 0.26, delay: 0.04 + idx * 0.015, ease: ADM_EASE }}
                      />
                    )}
                  </div>
                  <small>{showDateLabel ? item.date.slice(5) : '·'}</small>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="adm-chart-meta">
        <span>Avg order value: <b>{formatAdminINR(avgOrderVal)}</b></span>
        <span>Daily avg (active): <b>{formatAdminINR(activeDailyAvg)}</b></span>
        <span>Cancelled & refunded excluded</span>
      </div>
    </div>
  );
}

export function AdminToast({ toast }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id || toast.message}
          className={`adm-toast adm-toast--${toast.type}`}
          role="status"
          aria-live="polite"
          initial={reduce ? false : { opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? undefined : { opacity: 0, y: 10, scale: 0.96 }}
          transition={{ duration: 0.22, ease: ADM_EASE }}
        >
          <Check size={16} />
          <span>{toast.message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

