import { Router } from 'express';
import {
  adminBulkProducts,
  adminCleanupOrphanedMedia,
  adminCollectCodPayment,
  adminCreateAdmin,
  adminCreateProduct,
  adminDeleteBanner,
  adminDeleteBrand,
  adminDeleteCategory,
  adminDeleteCoupon,
  adminDeleteProduct,
  adminDeleteReview,
  adminDuplicateProduct,
  adminGetCustomerDetail,
  adminGetOrderDetail,
  adminGetReports,
  adminGetSettings,
  adminInventoryOverview,
  adminListActivityLogs,
  adminListAdmins,
  adminListBanners,
  adminListBrands,
  adminListCategories,
  adminListCoupons,
  adminListCustomers,
  adminListInventoryTransactions,
  adminListNotifications,
  adminListOrders,
  adminListPayments,
  adminListProducts,
  adminListReviews,
  adminMarkAllNotificationsRead,
  adminMarkNotificationRead,
  adminModerateReview,
  adminReorderCategories,
  adminReviewOrderReturn,
  adminToggleBannerStatus,
  adminToggleCouponStatus,
  adminUpdateAdmin,
  adminUpdateCustomerStatus,
  adminUpdateOrderStatus,
  adminUpdateProduct,
  adminUpdateSettings,
  adminUpdateStock,
  adminUpsertBanner,
  adminUpsertBrand,
  adminUpsertCategory,
  adminUpsertCoupon,
  getDashboardStats,
} from '../controllers/adminController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermission, requireRole } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  bannerSchema,
  brandSchema,
  bulkProductsSchema,
  categorySchema,
  couponSchema,
  createAdminUserSchema,
  createProductSchema,
  reorderCategoriesSchema,
  stockUpdateSchema,
  storeSettingsSchema,
  updateAdminUserSchema,
  updateProductSchema,
} from '../validators/catalogValidator.js';
import { collectCodSchema, reviewReturnSchema, updateOrderStatusSchema } from '../validators/orderValidator.js';

const router = Router();

router.use(authenticate, requireRole('admin'));

router.get('/stats', getDashboardStats);
router.get('/reports', adminGetReports);

router.get('/products', requirePermission('catalog', 'inventory'), adminListProducts);
router.post('/products', requirePermission('catalog'), validate(createProductSchema), adminCreateProduct);
router.post('/products/bulk', requirePermission('catalog', 'inventory'), validate(bulkProductsSchema), adminBulkProducts);
router.post('/products/:id/duplicate', requirePermission('catalog'), adminDuplicateProduct);
router.put('/products/:id', requirePermission('catalog'), validate(updateProductSchema), adminUpdateProduct);
router.patch('/products/:id/stock', requirePermission('catalog', 'inventory'), validate(stockUpdateSchema), adminUpdateStock);
router.delete('/products/:id', requirePermission('catalog'), adminDeleteProduct);

router.get('/categories', requirePermission('catalog'), adminListCategories);
router.post('/categories', requirePermission('catalog'), validate(categorySchema), adminUpsertCategory);
router.patch('/categories/reorder', requirePermission('catalog'), validate(reorderCategoriesSchema), adminReorderCategories);
router.put('/categories/:id', requirePermission('catalog'), validate(categorySchema), adminUpsertCategory);
router.delete('/categories/:id', requirePermission('catalog'), adminDeleteCategory);

router.get('/brands', requirePermission('catalog'), adminListBrands);
router.post('/brands', requirePermission('catalog'), validate(brandSchema), adminUpsertBrand);
router.put('/brands/:id', requirePermission('catalog'), validate(brandSchema), adminUpsertBrand);
router.delete('/brands/:id', requirePermission('catalog'), adminDeleteBrand);

router.get('/banners', requirePermission('marketing'), adminListBanners);
router.post('/banners', requirePermission('marketing'), validate(bannerSchema), adminUpsertBanner);
router.put('/banners/:id', requirePermission('marketing'), validate(bannerSchema), adminUpsertBanner);
router.patch('/banners/:id/status', requirePermission('marketing'), adminToggleBannerStatus);
router.delete('/banners/:id', requirePermission('marketing'), adminDeleteBanner);

router.get('/orders', requirePermission('orders'), adminListOrders);
router.get('/orders/:orderId', requirePermission('orders'), adminGetOrderDetail);
router.patch('/orders/:orderId/status', requirePermission('orders'), validate(updateOrderStatusSchema), adminUpdateOrderStatus);
router.post('/orders/:orderId/collect-cod', requirePermission('orders', 'finance'), validate(collectCodSchema), adminCollectCodPayment);
router.patch('/orders/:orderId/return', requirePermission('orders'), validate(reviewReturnSchema), adminReviewOrderReturn);

router.get('/inventory/summary', requirePermission('inventory', 'catalog'), adminInventoryOverview);
router.get('/inventory', requirePermission('inventory', 'catalog'), adminListInventoryTransactions);
router.get('/payments', requirePermission('finance', 'orders'), adminListPayments);

router.get('/customers', requirePermission('customers'), adminListCustomers);
router.get('/customers/:id', requirePermission('customers'), adminGetCustomerDetail);
router.patch('/customers/:id/status', requirePermission('customers'), adminUpdateCustomerStatus);

router.get('/reviews', requirePermission('catalog', 'marketing'), adminListReviews);
router.patch('/reviews/:id', requirePermission('catalog', 'marketing'), adminModerateReview);
router.delete('/reviews/:id', requirePermission('catalog', 'marketing'), adminDeleteReview);

router.get('/coupons', requirePermission('marketing'), adminListCoupons);
router.post('/coupons', requirePermission('marketing'), validate(couponSchema), adminUpsertCoupon);
router.put('/coupons/:code', requirePermission('marketing'), validate(couponSchema), adminUpsertCoupon);
router.patch('/coupons/:code/status', requirePermission('marketing'), adminToggleCouponStatus);
router.delete('/coupons/:code', requirePermission('marketing'), adminDeleteCoupon);

router.get('/notifications', adminListNotifications);
router.patch('/notifications/read-all', adminMarkAllNotificationsRead);
router.patch('/notifications/:id/read', adminMarkNotificationRead);

router.get('/delivery', requirePermission('settings'), adminGetSettings);
router.put('/delivery', requirePermission('settings'), validate(storeSettingsSchema), adminUpdateSettings);
router.get('/settings', requirePermission('settings'), adminGetSettings);
router.put('/settings', requirePermission('settings'), validate(storeSettingsSchema), adminUpdateSettings);

router.post('/media/cleanup-orphans', requirePermission('catalog', 'settings'), adminCleanupOrphanedMedia);

router.get('/admins', requirePermission('admins'), adminListAdmins);
router.post('/admins', requirePermission('admins'), validate(createAdminUserSchema), adminCreateAdmin);
router.put('/admins/:id', requirePermission('admins'), validate(updateAdminUserSchema), adminUpdateAdmin);

router.get('/activity-logs', requirePermission('admins'), adminListActivityLogs);

export default router;
