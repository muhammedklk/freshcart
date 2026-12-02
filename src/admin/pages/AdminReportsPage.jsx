import React, { useCallback, useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { adminService } from '../../services/adminService';
import {
  EmptyPanel,
  ErrorPanel,
  StatusBadge,
  TableSkeleton,
  downloadCSV,
  formatAdminDate,
  formatAdminINR,
} from '../components/AdminUI';

const TABS = [
  { id: 'sales', label: 'Daily Sales' },
  { id: 'products', label: 'Product Sales' },
  { id: 'categories', label: 'Category Revenue' },
  { id: 'customers', label: 'Customer Spend' },
  { id: 'inventory', label: 'Inventory Health' },
  { id: 'coupons', label: 'Coupon Usage' },
];

export default function AdminReportsPage() {
  const [tab, setTab] = useState('sales');
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [categories, setCategories] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    adminService.listCategories().then((d) => setCategories(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { range, category, status };
      if (range === 'custom') {
        if (from) params.from = from;
        if (to) params.to = to;
      }
      const data = await adminService.getReports(params);
      setReport(data);
    } catch (err) {
      setError(err?.message || 'Unable to generate analytics reports.');
    } finally {
      setLoading(false);
    }
  }, [range, from, to, category, status]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const activeRows = report
    ? {
        sales: report.salesByDay || [],
        products: report.productReport || [],
        categories: report.categoryReport || [],
        customers: report.customerReport || [],
        inventory: report.inventoryReport || [],
        coupons: report.couponReport || [],
      }[tab]
    : [];

  return (
    <>
      <div className="adm-page-head no-print">
        <div>
          <h1>Analytics & Exports</h1>
          <p>Cross-cut sales, SKU velocity, category margin, customer LTV, stock health, and coupon ROI.</p>
        </div>
        <div className="adm-head-actions">
          <button type="button" className="adm-btn adm-btn--ghost" onClick={() => window.print()}>
            <Printer size={15} /> Print Report
          </button>
          <button
            type="button"
            className="adm-btn adm-btn--primary"
            disabled={!activeRows.length}
            onClick={() => downloadCSV(`freshcart-report-${tab}-${range}.csv`, activeRows)}
          >
            <Download size={15} /> Export Active CSV
          </button>
        </div>
      </div>

      <div className="adm-card">
        <div className="adm-toolbar no-print">
          <div className="adm-filters-row">
            <select className="adm-select" value={range} onChange={(e) => setRange(e.target.value)}>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="all">All Time</option>
              <option value="custom">Custom Dates</option>
            </select>
            {range === 'custom' && (
              <>
                <input type="date" className="adm-input" style={{ width: 'auto' }} value={from} onChange={(e) => setFrom(e.target.value)} />
                <input type="date" className="adm-input" style={{ width: 'auto' }} value={to} onChange={(e) => setTo(e.target.value)} />
              </>
            )}
            <select className="adm-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All Categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className="adm-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All Order Statuses</option>
              <option value="delivered">Delivered</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }} className="no-print">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`adm-btn adm-btn--sm ${tab === t.id ? 'adm-btn--primary' : 'adm-btn--ghost'}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && <ErrorPanel message={error} onRetry={loadReports} />}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : !activeRows.length ? (
          <EmptyPanel title="No records for selected report" copy="Broaden your date window or filter parameters." />
        ) : (
          <div className="adm-table-wrap">
            {tab === 'sales' && (
              <table className="adm-table">
                <thead><tr><th>Date</th><th>Orders</th><th>Gross Subtotal</th><th>Discounts</th><th>Delivery Fees</th><th>Net Revenue</th></tr></thead>
                <tbody>
                  {activeRows.map((r) => (
                    <tr key={r.date}>
                      <td><b>{r.date}</b></td>
                      <td>{r.orders}</td>
                      <td>{formatAdminINR(r.grossRevenue)}</td>
                      <td>{formatAdminINR(r.discounts)}</td>
                      <td>{formatAdminINR(r.deliveryFees)}</td>
                      <td><b>{formatAdminINR(r.netRevenue)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {tab === 'products' && (
              <table className="adm-table">
                <thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Units Sold</th><th>Revenue</th><th>Stock Left</th></tr></thead>
                <tbody>
                  {activeRows.map((r) => (
                    <tr key={r.productId}>
                      <td><b>{r.name}</b></td>
                      <td>{r.sku}</td>
                      <td style={{ textTransform: 'capitalize' }}>{r.category}</td>
                      <td>{r.unitsSold}</td>
                      <td><b>{formatAdminINR(r.revenue)}</b></td>
                      <td>{r.currentStock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {tab === 'categories' && (
              <table className="adm-table">
                <thead><tr><th>Category</th><th>Orders</th><th>Units Sold</th><th>Revenue</th></tr></thead>
                <tbody>
                  {activeRows.map((r) => (
                    <tr key={r.category}>
                      <td style={{ textTransform: 'capitalize' }}><b>{r.category}</b></td>
                      <td>{r.orders}</td>
                      <td>{r.unitsSold}</td>
                      <td><b>{formatAdminINR(r.revenue)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {tab === 'customers' && (
              <table className="adm-table">
                <thead><tr><th>Customer</th><th>Email</th><th>Orders</th><th>Total Spent</th><th>Last Order</th></tr></thead>
                <tbody>
                  {activeRows.map((r, i) => (
                    <tr key={r.customerId || i}>
                      <td><b>{r.name || 'Customer'}</b></td>
                      <td>{r.email}</td>
                      <td>{r.orders}</td>
                      <td><b>{formatAdminINR(r.totalSpent)}</b></td>
                      <td>{formatAdminDate(r.lastOrderAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {tab === 'inventory' && (
              <table className="adm-table">
                <thead><tr><th>SKU</th><th>Product</th><th>Brand</th><th>Category</th><th>Price</th><th>Stock</th><th>Availability</th></tr></thead>
                <tbody>
                  {activeRows.map((r) => (
                    <tr key={r.id || r._id}>
                      <td>{r.sku}</td>
                      <td><b>{r.name}</b></td>
                      <td>{r.brand}</td>
                      <td style={{ textTransform: 'capitalize' }}>{r.category}</td>
                      <td>{formatAdminINR(r.price)}</td>
                      <td><b>{r.stock}</b></td>
                      <td><StatusBadge value={r.availability} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {tab === 'coupons' && (
              <table className="adm-table">
                <thead><tr><th>Coupon Code</th><th>Redemptions</th><th>Discount Given</th><th>Attributed Revenue</th></tr></thead>
                <tbody>
                  {activeRows.map((r) => (
                    <tr key={r.code}>
                      <td><b>{r.code}</b></td>
                      <td>{r.redemptions}</td>
                      <td>{formatAdminINR(r.totalDiscountGiven)}</td>
                      <td><b>{formatAdminINR(r.revenueGenerated)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </>
  );
}

