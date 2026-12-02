import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import { SiteLayout } from './layouts/SiteLayout';
import { HomePage } from './pages/HomePage';
import { AdminProvider } from './admin/AdminContext';
import AdminLayout, { PermissionGate } from './admin/AdminLayout';

const CategoriesPage = lazy(() => import('./pages/ShopPages').then((m) => ({ default: m.CategoriesPage })));
const CategoryPage = lazy(() => import('./pages/ShopPages').then((m) => ({ default: m.CategoryPage })));
const SearchPage = lazy(() => import('./pages/ShopPages').then((m) => ({ default: m.SearchPage })));
const ShopPage = lazy(() => import('./pages/ShopPages').then((m) => ({ default: m.ShopPage })));
const ProductPage = lazy(() => import('./pages/ProductPage').then((m) => ({ default: m.ProductPage })));
const CartPage = lazy(() => import('./pages/CommercePages').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('./pages/CommercePages').then((m) => ({ default: m.CheckoutPage })));
const SuccessPage = lazy(() => import('./pages/CommercePages').then((m) => ({ default: m.SuccessPage })));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const LoginPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.RegisterPage })));
const AboutPage = lazy(() => import('./pages/InfoPages').then((m) => ({ default: m.AboutPage })));
const AccountPage = lazy(() => import('./pages/InfoPages').then((m) => ({ default: m.AccountPage })));
const ContactPage = lazy(() => import('./pages/InfoPages').then((m) => ({ default: m.ContactPage })));
const ContentPage = lazy(() => import('./pages/InfoPages').then((m) => ({ default: m.ContentPage })));
const NotFoundPage = lazy(() => import('./pages/InfoPages').then((m) => ({ default: m.NotFoundPage })));
const OrdersPage = lazy(() => import('./pages/InfoPages').then((m) => ({ default: m.OrdersPage })));
const WishlistPage = lazy(() => import('./pages/InfoPages').then((m) => ({ default: m.WishlistPage })));

const AdminLoginPage = lazy(() => import('./admin/pages/AdminLoginPage'));
const AdminOverviewPage = lazy(() => import('./admin/pages/AdminOverviewPage'));
const AdminProductsPage = lazy(() => import('./admin/pages/AdminProductsPage'));
const AdminCategoriesPage = lazy(() => import('./admin/pages/AdminCategoriesPage'));
const AdminBrandsPage = lazy(() => import('./admin/pages/AdminBrandsPage'));
const AdminInventoryPage = lazy(() => import('./admin/pages/AdminInventoryPage'));
const AdminOrdersPage = lazy(() => import('./admin/pages/AdminOrdersPage'));
const AdminCustomersPage = lazy(() => import('./admin/pages/AdminCustomersPage'));
const AdminCouponsPage = lazy(() => import('./admin/pages/AdminCouponsPage'));
const AdminBannersPage = lazy(() => import('./admin/pages/AdminBannersPage'));
const AdminReviewsPage = lazy(() => import('./admin/pages/AdminReviewsPage'));
const AdminPaymentsPage = lazy(() => import('./admin/pages/AdminPaymentsPage'));
const AdminReportsPage = lazy(() => import('./admin/pages/AdminReportsPage'));
const AdminNotificationsPage = lazy(() => import('./admin/pages/AdminNotificationsPage'));
const AdminTeamPage = lazy(() => import('./admin/pages/AdminTeamPage'));
const AdminActivityLogsPage = lazy(() => import('./admin/pages/AdminActivityLogsPage'));
const AdminSettingsPage = lazy(() => import('./admin/pages/AdminSettingsPage'));

const AdminFallback = () => (
  <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', fontFamily: 'DM Sans, sans-serif', color: '#2e6b43', fontWeight: 700 }}>
    Loading admin console…
  </div>
);

const AdminRouter = () => (
  <AdminProvider>
    <Suspense fallback={<AdminFallback />}>
      <Routes>
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="reports" element={<PermissionGate permission="orders"><AdminReportsPage /></PermissionGate>} />
          <Route path="products" element={<PermissionGate permission="catalog"><AdminProductsPage /></PermissionGate>} />
          <Route path="categories" element={<PermissionGate permission="catalog"><AdminCategoriesPage /></PermissionGate>} />
          <Route path="brands" element={<PermissionGate permission="catalog"><AdminBrandsPage /></PermissionGate>} />
          <Route path="inventory" element={<PermissionGate permission="inventory"><AdminInventoryPage /></PermissionGate>} />
          <Route path="orders" element={<PermissionGate permission="orders"><AdminOrdersPage /></PermissionGate>} />
          <Route path="customers" element={<PermissionGate permission="customers"><AdminCustomersPage /></PermissionGate>} />
          <Route path="payments" element={<PermissionGate permission="finance"><AdminPaymentsPage /></PermissionGate>} />
          <Route path="coupons" element={<PermissionGate permission="marketing"><AdminCouponsPage /></PermissionGate>} />
          <Route path="banners" element={<PermissionGate permission="marketing"><AdminBannersPage /></PermissionGate>} />
          <Route path="reviews" element={<PermissionGate permission="catalog"><AdminReviewsPage /></PermissionGate>} />
          <Route path="notifications" element={<AdminNotificationsPage />} />
          <Route path="admins" element={<PermissionGate permission="admins"><AdminTeamPage /></PermissionGate>} />
          <Route path="activity-logs" element={<PermissionGate permission="admins"><AdminActivityLogsPage /></PermissionGate>} />
          <Route path="settings" element={<PermissionGate permission="settings"><AdminSettingsPage /></PermissionGate>} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </Suspense>
  </AdminProvider>
);

const RouteFallback = () => (
  <div style={{ minHeight: '50vh', display: 'grid', placeItems: 'center', color: '#2e6b43', fontWeight: 700 }}>
    Loading…
  </div>
);

const RoutedApp = () => (
  <Suspense fallback={<RouteFallback />}>
    <Routes>
      <Route element={<SiteLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/category/:slug" element={<CategoryPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/product/:id" element={<ProductPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/order-success/:orderId" element={<SuccessPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/:orderId" element={<SuccessPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/faq" element={<ContentPage type="faq" />} />
          <Route path="/privacy" element={<ContentPage type="privacy" />} />
          <Route path="/terms" element={<ContentPage type="terms" />} />
          <Route path="/shipping-policy" element={<ContentPage type="shipping" />} />
          <Route path="/shipping" element={<ContentPage type="shipping" />} />
          <Route path="/return-refund-policy" element={<ContentPage type="returns" />} />
          <Route path="/returns" element={<ContentPage type="returns" />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
  </Suspense>
);

export default function App() {
  const location = useLocation();
  if (location.pathname.startsWith('/admin')) {
    return <AdminRouter />;
  }
  return (
    <StoreProvider>
      <RoutedApp />
    </StoreProvider>
  );
}
