import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  IndianRupee,
  Package,
  PackageX,
  RefreshCw,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import {
  EmptyPanel,
  ErrorPanel,
  RevenueChart,
  StatCard,
  StatusBadge,
  TableSkeleton,
  formatAdminDate,
  formatAdminINR,
} from '../components/AdminUI';

const RANGES = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom' },
];

export default function AdminOverviewPage() {
  const { adminUser } = useAdmin();
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { range };
      if (range === 'custom') {
        if (from) params.from = from;
        if (to) params.to = to;
      }
      const data = await adminService.getDashboardStats(params);
      setStats(data);
    } catch (err) {
      setError(err?.message || 'Could not load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [range, from, to]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Welcome back, {adminUser?.name?.split(' ')[0] || 'Admin'}</h1>
          <p>Live operational overview across sales, orders, catalog, and fulfillment health.</p>
        </div>
        <div className="adm-head-actions">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`adm-btn adm-btn--sm ${range === r.id ? 'adm-btn--primary' : 'adm-btn--ghost'}`}
              onClick={() => setRange(r.id)}
            >
              {r.label}
            </button>
          ))}
          <button type="button" className="adm-icon-btn" onClick={loadStats} aria-label="Refresh dashboard" title="Refresh">
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {range === 'custom' && (
        <div className="adm-card" style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label className="adm-field" style={{ minWidth: 170 }}>
            <span>From Date</span>
            <input type="date" className="adm-input" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="adm-field" style={{ minWidth: 170 }}>
            <span>To Date</span>
            <input type="date" className="adm-input" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <button type="button" className="adm-btn adm-btn--primary adm-btn--sm" onClick={loadStats}>
            Apply Dates
          </button>
        </div>
      )}

      {error && <ErrorPanel message={error} onRetry={loadStats} />}

      {loading ? (
        <TableSkeleton rows={6} />
      ) : stats ? (
        <>
          <section className="adm-stats-grid" aria-label="Key store metrics">
            <StatCard label="Total Revenue" value={formatAdminINR(stats.orders?.totalRevenue)} hint="Excludes cancelled & refunded" icon={IndianRupee} />
            <StatCard label="Total Orders" value={stats.orders?.totalOrders ?? 0} hint={`${stats.categories ?? 0} categories · ${stats.brands ?? 0} brands`} icon={ShoppingBag} />
            <StatCard label="Active Products" value={stats.products?.total ?? 0} hint={`${stats.products?.active ?? 0} published live`} icon={Package} />
            <StatCard label="Total Customers" value={stats.customers ?? 0} hint="Registered shoppers" icon={Users} />
            <StatCard label="Pending Orders" value={stats.orders?.pendingOrders ?? 0} hint="Awaiting fulfillment" icon={Clock} tone="warn" />
            <StatCard label="Delivered Orders" value={stats.orders?.deliveredOrders ?? 0} hint="Completed deliveries" icon={CheckCircle2} />
            <StatCard
              label="Cancelled / Returned"
              value={(stats.orders?.cancelledOrders ?? 0) + (stats.orders?.returnedOrders ?? 0)}
              hint={`${stats.orders?.cancelledOrders ?? 0} cancelled · ${stats.orders?.returnedOrders ?? 0} returned`}
              icon={Ban}
              tone="danger"
            />
            <StatCard label="Low Stock Alerts" value={stats.products?.lowStock ?? 0} hint="Require restocking soon" icon={AlertTriangle} tone="warn" />
            <StatCard label="Out of Stock" value={stats.products?.outOfStock ?? 0} hint="Unavailable to customers" icon={PackageX} tone="danger" />
          </section>

          <section className="adm-two-col">
            <div className="adm-card adm-card--stretch">
              <div className="adm-card__head">
                <h3>Revenue & Order Velocity</h3>
                <Link to="/admin/reports" className="adm-btn adm-btn--ghost adm-btn--sm">
                  Full Reports <ArrowRight size={14} />
                </Link>
              </div>
              <RevenueChart series={stats.salesSeries || []} range={range} />
            </div>

            <div className="adm-card">
              <div className="adm-card__head">
                <h3>Category Revenue Share</h3>
              </div>
              {stats.categoryPerformance?.length ? (
                <div className="adm-rank-list">
                  {stats.categoryPerformance.slice(0, 6).map((cat) => (
                    <div className="adm-rank-row" key={cat._id}>
                      <div>
                        <b style={{ textTransform: 'capitalize', fontSize: 13 }}>{cat._id}</b>
                        <div style={{ fontSize: 11, color: '#6c776b' }}>{cat.unitsSold} units sold</div>
                      </div>
                      <strong style={{ fontSize: 14 }}>{formatAdminINR(cat.revenue)}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyPanel title="No category sales yet" copy="Completed order line items appear here." />
              )}
            </div>
          </section>

          <section className="adm-grid-2">
            <div className="adm-card">
              <div className="adm-card__head">
                <h3>Top Selling Products</h3>
                <Link to="/admin/products" className="adm-btn adm-btn--ghost adm-btn--sm">Catalog</Link>
              </div>
              {stats.topProducts?.length ? (
                <div className="adm-rank-list">
                  {stats.topProducts.map((item) => (
                    <div className="adm-rank-row" key={item._id}>
                      <div className="adm-cell-product">
                        {item.image && <img className="adm-thumb" src={item.image} alt={item.name} />}
                        <div>
                          <b>{item.name}</b>
                          <small>{item.unitsSold} units sold</small>
                        </div>
                      </div>
                      <strong>{formatAdminINR(item.revenue)}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyPanel title="No product sales yet" copy="Top sellers populate from active customer orders." />
              )}
            </div>

            <div className="adm-card">
              <div className="adm-card__head">
                <h3>Low & Out-of-Stock Watchlist</h3>
                <Link to="/admin/inventory" className="adm-btn adm-btn--ghost adm-btn--sm">Adjust Stock</Link>
              </div>
              {stats.products?.lowStockList?.length ? (
                <div className="adm-rank-list">
                  {stats.products.lowStockList.map((item) => (
                    <div className="adm-rank-row" key={item.id || item._id}>
                      <div className="adm-cell-product">
                        {item.image && <img className="adm-thumb" src={item.image} alt={item.name} />}
                        <div>
                          <b>{item.name}</b>
                          <small>{item.sku || item.id} · {item.category}</small>
                        </div>
                      </div>
                      <StatusBadge value={item.stock <= 0 ? 'Out of stock' : 'Low stock'} label={`${item.stock} left`} />
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyPanel title="Inventory healthy" copy="No products below the configured low-stock threshold." />
              )}
            </div>
          </section>

          <section className="adm-two-col">
            <div className="adm-card adm-card--stretch">
              <div className="adm-card__head">
                <h3>Recent Orders</h3>
                <Link to="/admin/orders" className="adm-btn adm-btn--ghost adm-btn--sm">All Orders</Link>
              </div>
              {stats.recentOrders?.length ? (
                <div className="adm-table-wrap">
                  <table className="adm-table" style={{ minWidth: 520 }}>
                    <thead>
                      <tr>
                        <th>Order ID</th>
                        <th>Customer</th>
                        <th>Total</th>
                        <th>Status</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.recentOrders.map((ord) => (
                        <tr key={ord.orderId}>
                          <td>
                            <Link to={`/admin/orders?orderId=${encodeURIComponent(ord.orderId)}`} style={{ fontWeight: 800, color: '#2e6b43' }}>
                              {ord.orderId}
                            </Link>
                          </td>
                          <td>{ord.customer?.name || 'Customer'}</td>
                          <td><b>{formatAdminINR(ord.total)}</b></td>
                          <td><StatusBadge value={ord.orderStatus} /></td>
                          <td>{formatAdminDate(ord.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyPanel title="No orders placed yet" copy="New customer orders appear here in real time." />
              )}
            </div>

            <div className="adm-card">
              <div className="adm-card__head">
                <h3>Recent Customers & Status Split</h3>
                <Link to="/admin/customers" className="adm-btn adm-btn--ghost adm-btn--sm">Customers</Link>
              </div>
              {stats.statusBreakdown?.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                  {stats.statusBreakdown.map((sb) => (
                    <StatusBadge key={sb._id} value={sb._id} label={`${sb._id.replace(/_/g, ' ')}: ${sb.count}`} />
                  ))}
                </div>
              )}
              {stats.recentCustomers?.length ? (
                <div className="adm-rank-list">
                  {stats.recentCustomers.map((cust) => (
                    <div className="adm-rank-row" key={cust.id || cust._id}>
                      <div>
                        <b style={{ fontSize: 13 }}>{cust.name}</b>
                        <div style={{ fontSize: 11, color: '#6c776b' }}>{cust.email}</div>
                      </div>
                      <StatusBadge value={cust.status} />
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyPanel title="No recent signups" copy="Customer registrations show up here." />
              )}
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}

