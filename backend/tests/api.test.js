process.env.NODE_ENV = 'test';
process.env.RAZORPAY_KEY_ID = 'rzp_test_local_12345';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_for_hmac_verification_123';
process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_webhook_secret_123';

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';

const { createApp } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { Address } = await import('../src/models/Address.js');
const { InventoryTransaction } = await import('../src/models/InventoryTransaction.js');
const { Product } = await import('../src/models/Product.js');
const { PaymentTransaction } = await import('../src/models/PaymentTransaction.js');
const { User } = await import('../src/models/User.js');
const { ActivityLog } = await import('../src/models/ActivityLog.js');
const { createInitialSuperAdmin } = await import('../src/services/adminBootstrapService.js');
const { seedDatabase } = await import('../src/services/seedService.js');
const { computeRazorpayPaymentSignature, computeWebhookSignature } = await import('../src/services/paymentService.js');
const { generateResetToken } = await import('../src/services/tokenService.js');

let replSet;
let app;
let customerToken = '';
let customerCookie = '';
let adminToken = '';
let createdOrderId = '';
let reviewId = '';

before(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDB(replSet.getUri('freshcart_test'));
  await seedDatabase({ seedUsers: true });
  app = createApp();
});

after(async () => {
  await disconnectDB();
  if (replSet) await replSet.stop();
});

describe('FreshCart Complete Backend Audit & Integration Suite', () => {
  it('1. Health, API v1 versioning, delivery config & security/CSRF headers', async () => {
    const [v1Health, legacyHealth, deliveryConfig, pinCheck] = await Promise.all([
      request(app).get('/api/v1/health'),
      request(app).get('/api/health'),
      request(app).get('/api/v1/delivery/settings'),
      request(app).get('/api/v1/delivery/check?pin=560038'),
    ]);

    assert.equal(v1Health.status, 200);
    assert.equal(legacyHealth.status, 200);
    assert.equal(v1Health.headers['x-powered-by'], undefined);
    assert.equal(deliveryConfig.status, 200);
    assert.equal(deliveryConfig.body.data.freeDeliveryThreshold, 799);
    assert.equal(pinCheck.status, 200);
    assert.equal(pinCheck.body.data.serviceable, true);

    // CSRF/Origin guard blocks untrusted browser origin on state-changing routes
    const badOrigin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil-attacker.example.com')
      .send({ email: 'meera@freshcart.demo', password: 'FreshCart@123' });
    assert.equal(badOrigin.status, 403);
  });

  it('2. Registration, privilege-escalation guard, email verification & registration notification', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Test Customer',
        email: 'customer.test@freshcart.demo',
        phone: '9876543211',
        password: 'Password@123',
        role: 'admin',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.user.role, 'customer');
    assert.equal(res.body.data.user.emailVerified, false);
    assert.equal(res.body.data.user.passwordHash, undefined);
    customerToken = res.body.data.accessToken;
    customerCookie = res.headers['set-cookie']?.[0] || '';
    assert.ok(customerCookie.includes('HttpOnly'));

    // Verify email flow
    const { plainToken, tokenHash } = generateResetToken();
    await User.findOneAndUpdate(
      { email: 'customer.test@freshcart.demo' },
      { $set: { emailVerificationTokenHash: tokenHash, emailVerificationExpiresAt: new Date(Date.now() + 3600000) } },
    );
    const verifyRes = await request(app).post('/api/v1/auth/verify-email').send({ token: plainToken });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.user.emailVerified, true);

    // Registration triggered in-app/email fallback notification
    const notesRes = await request(app).get('/api/v1/notifications').set('Authorization', `Bearer ${customerToken}`);
    assert.equal(notesRes.status, 200);
    assert.ok(notesRes.body.data.items.some((n) => n.type === 'registration'));
    const firstNoteId = notesRes.body.data.items[0].id;
    const readRes = await request(app)
      .patch(`/api/v1/notifications/${firstNoteId}/read`)
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(readRes.status, 200);
    assert.equal(readRes.body.data.read, true);
  });

  it('3. Refresh token rotation, replay detection, failed-login lockout & password reset/change', async () => {
    const firstRefresh = await request(app).post('/api/v1/auth/refresh').set('Cookie', customerCookie);
    assert.equal(firstRefresh.status, 200);
    const replay = await request(app).post('/api/v1/auth/refresh').set('Cookie', customerCookie);
    assert.equal(replay.status, 401);

    // Failed login attempt lockout check (5 wrong passwords trigger 429 cooldown)
    for (let i = 0; i < 5; i += 1) {
      const badLogin = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'customer.test@freshcart.demo', password: 'WrongPassword!' });
      assert.equal(badLogin.status, 401);
    }
    const locked = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'customer.test@freshcart.demo', password: 'Password@123' });
    assert.equal(locked.status, 429);

    // Reset password clears lockout & revokes refresh tokens
    const { plainToken, tokenHash } = generateResetToken();
    await User.findOneAndUpdate(
      { email: 'customer.test@freshcart.demo' },
      { $set: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: new Date(Date.now() + 600000) } },
    );
    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: plainToken, newPassword: 'NewPassword@456' });
    assert.equal(resetRes.status, 200);

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'customer.test@freshcart.demo', password: 'NewPassword@456' });
    assert.equal(loginRes.status, 200);
    customerToken = loginRes.body.data.accessToken;

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@freshcart.demo', password: process.env.SEED_ADMIN_PASSWORD || 'Admin@FreshCart2026' });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.body.data.accessToken;
  });

  it('4. Seeded catalog: Products, Categories, Brands, Banners & Addresses collection sync', async () => {
    const allRes = await request(app).get('/api/v1/products?limit=12&page=1');
    assert.equal(allRes.status, 200);
    assert.equal(allRes.body.pagination.total, 80);

    const searchRes = await request(app).get('/api/v1/products?query=DairyPure');
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.length, 1);

    const catsRes = await request(app).get('/api/v1/categories');
    assert.equal(catsRes.status, 200);
    assert.equal(catsRes.body.data.length, 8);

    const brandsRes = await request(app).get('/api/v1/brands');
    assert.equal(brandsRes.status, 200);
    assert.ok(brandsRes.body.data.length > 10);

    // Address CRUD writes to dedicated Address collection + syncs User
    const addrRes = await request(app)
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        label: 'Home',
        fullName: 'Test Customer',
        phone: '9876543211',
        street: '10 Residency Rd',
        city: 'Bengaluru',
        state: 'Karnataka',
        pin: '560025',
        isDefault: true,
      });
    assert.equal(addrRes.status, 201);
    const addrCount = await Address.countDocuments({ street: '10 Residency Rd' });
    assert.equal(addrCount, 1);
  });

  it('5. Cart coupon routes, Wishlist move-to-cart & Admin Tax/Delivery configuration', async () => {
    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: 'fruits-01', unit: '1 kg', quantity: 3 });

    const couponApply = await request(app)
      .post('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'FRESH150' });
    assert.equal(couponApply.status, 200);
    assert.equal(couponApply.body.data.totals.couponDiscount, 150);

    // Update store tax config cleanly -> verify cart reflects live taxRate calculation
    const taxUpdate = await request(app)
      .put('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ taxRate: 10, taxIncludedInPrice: false });
    assert.equal(taxUpdate.status, 200);

    const cartWithTax = await request(app).get('/api/v1/cart').set('Authorization', `Bearer ${customerToken}`);
    assert.equal(cartWithTax.status, 200);
    assert.equal(cartWithTax.body.data.totals.taxRate, 10);
    // (567 - 150) * 10% = 42 tax; 567 + 59 + 42 - 150 = 518
    assert.equal(cartWithTax.body.data.totals.taxAmount, 42);
    assert.equal(cartWithTax.body.data.totals.total, 518);

    // Restore default 0 tax for standard total expectation
    await request(app)
      .put('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ taxRate: 0, taxIncludedInPrice: true });

    await request(app).delete('/api/v1/cart/coupon').set('Authorization', `Bearer ${customerToken}`);
  });

  it('6. Checkout idempotency, Payment verification, Webhook dedup, Status transition guard & Returns', async () => {
    const beforeProduct = await Product.findOne({ id: 'fruits-01' });
    const initialStock = beforeProduct.stock;

    const idemKey = `idem-${crypto.randomUUID()}`;
    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        customer: {
          name: 'Test Customer',
          email: 'customer.test@freshcart.demo',
          phone: '9876543211',
          address: '10 Residency Rd',
          city: 'Bengaluru',
          state: 'Karnataka',
          pin: '560025',
          payment: 'online',
        },
        couponCode: 'FRESH150',
        idempotencyKey: idemKey,
      });
    assert.equal(orderRes.status, 201);
    createdOrderId = orderRes.body.data.orderId;

    const invReserved = await InventoryTransaction.countDocuments({ orderId: createdOrderId, type: 'order_reserved' });
    assert.equal(invReserved, 1);

    // Idempotent replay
    const replay = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        customer: {
          name: 'Test Customer',
          email: 'customer.test@freshcart.demo',
          phone: '9876543211',
          address: '10 Residency Rd',
          city: 'Bengaluru',
          state: 'Karnataka',
          pin: '560025',
          payment: 'online',
        },
        couponCode: 'FRESH150',
        idempotencyKey: idemKey,
      });
    assert.equal(replay.status, 200);
    assert.equal(replay.body.data.orderId, createdOrderId);

    // Verify valid payment signature -> check payment history
    const sig = computeRazorpayPaymentSignature('order_rzp_1', 'pay_rzp_1');
    const payRes = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: createdOrderId,
        providerOrderId: 'order_rzp_1',
        providerPaymentId: 'pay_rzp_1',
        signature: sig,
      });
    assert.equal(payRes.status, 200);
    assert.equal(payRes.body.data.paymentStatus, 'paid');

    const payHistory = await request(app).get('/api/v1/payments/history').set('Authorization', `Bearer ${customerToken}`);
    assert.equal(payHistory.status, 200);
    assert.ok(payHistory.body.data.length >= 1);

    // Webhook deduplication check
    const whBody = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_rzp_1', order_id: 'order_rzp_1' } } } });
    const whSig = computeWebhookSignature(whBody, process.env.RAZORPAY_WEBHOOK_SECRET);
    const wh1 = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_1001')
      .set('Content-Type', 'application/json')
      .send(whBody);
    assert.equal(wh1.status, 200);
    assert.equal(wh1.body.data.duplicate, false);

    const wh2 = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_1001')
      .set('Content-Type', 'application/json')
      .send(whBody);
    assert.equal(wh2.status, 200);
    assert.equal(wh2.body.data.duplicate, true);

    // Disallow invalid status jump confirmed -> delivered without shipping step
    const badJump = await request(app)
      .patch(`/api/v1/admin/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderStatus: 'delivered' });
    assert.equal(badJump.status, 400);

    // Valid transition path to delivered -> submit return -> admin complete return & verify stock restored
    for (const nextStatus of ['packed', 'out_for_delivery', 'delivered']) {
      const stepRes = await request(app)
        .patch(`/api/v1/admin/orders/${createdOrderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ orderStatus: nextStatus });
      assert.equal(stepRes.status, 200);
    }

    const retReq = await request(app)
      .post(`/api/v1/orders/${createdOrderId}/return`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Damaged outer box upon delivery' });
    assert.equal(retReq.status, 201);

    const retDone = await request(app)
      .patch(`/api/v1/admin/orders/${createdOrderId}/return`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'completed', adminNote: 'Picked up & restocked sealed box' });
    assert.equal(retDone.status, 200);
    assert.equal(retDone.body.data.orderStatus, 'returned');

    const restoredProd = await Product.findOne({ id: 'fruits-01' });
    assert.equal(restoredProd.stock, initialStock);
  });

  it('7. Review create/update/delete, Upload reference protection & Admin bulk/inventory/settings APIs', async () => {
    const revCreate = await request(app)
      .post('/api/v1/reviews/fruits-01')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ rating: 4, comment: 'Good fresh taste!' });
    assert.equal(revCreate.status, 201);
    reviewId = revCreate.body.data.review.id;
    assert.equal(revCreate.body.data.review.verifiedPurchase, true);

    const revUpdate = await request(app)
      .put(`/api/v1/reviews/item/${reviewId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ rating: 5, comment: 'Updated: super crisp!' });
    assert.equal(revUpdate.status, 200);
    assert.equal(revUpdate.body.data.rating, 5);

    const revDelete = await request(app)
      .delete(`/api/v1/reviews/item/${reviewId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(revDelete.status, 200);

    // Referenced image cannot be deleted (refCount > 0)
    const prod = await Product.findOne({ id: 'fruits-01' });
    const delProtectedImg = await request(app)
      .delete('/api/v1/uploads')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ type: 'product', url: prod.image });
    assert.equal(delProtectedImg.status, 409);

    // Spoofed upload rejected cleanly
    const tmpFakePng = path.join(os.tmpdir(), 'fake-payload.png');
    await fs.writeFile(tmpFakePng, 'not-a-real-png');
    const badUpload = await request(app)
      .post('/api/v1/uploads/single')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('type', 'product')
      .attach('image', tmpFakePng);
    assert.equal(badUpload.status, 400);
    await fs.unlink(tmpFakePng).catch(() => {});

    // Admin bulk action + inventory ledger + category reorder + banner toggle + notifications + payments
    const bulkRes = await request(app)
      .post('/api/v1/admin/products/bulk')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ids: ['fruits-02'], action: 'set_featured', featured: true });
    assert.equal(bulkRes.status, 200);

    const invRes = await request(app)
      .get('/api/v1/admin/inventory?productId=fruits-01')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(invRes.status, 200);
    assert.ok(invRes.body.data.length >= 2);

    const [reorderRes, toggleBanner, adminPayRes, adminNotifRes, cleanupOrphans] = await Promise.all([
      request(app).patch('/api/v1/admin/categories/reorder').set('Authorization', `Bearer ${adminToken}`).send({ orders: [{ id: 'fruits', displayOrder: 1 }] }),
      request(app).patch('/api/v1/admin/banners/hero-main/status').set('Authorization', `Bearer ${adminToken}`).send({ active: true }),
      request(app).get('/api/v1/admin/payments').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/v1/admin/notifications').set('Authorization', `Bearer ${adminToken}`),
      request(app).post('/api/v1/admin/media/cleanup-orphans').set('Authorization', `Bearer ${adminToken}`),
    ]);

    assert.equal(reorderRes.status, 200);
    assert.equal(toggleBanner.status, 200);
    assert.equal(adminPayRes.status, 200);
    assert.equal(adminNotifRes.status, 200);
    assert.equal(cleanupOrphans.status, 200);
  });

  it('8. Phase 3 Admin Dashboard stats, reports, duplicate/reassign, RBAC, activity logs & maintenance mode', async () => {
    const [statsRes, reportsRes, brandsRes, orderDetailRes, customersRes] = await Promise.all([
      request(app).get('/api/v1/admin/stats?range=30d').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/v1/admin/reports?range=30d').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/v1/admin/brands').set('Authorization', `Bearer ${adminToken}`),
      request(app).get(`/api/v1/admin/orders/${createdOrderId}`).set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/v1/admin/customers').set('Authorization', `Bearer ${adminToken}`),
    ]);

    assert.equal(statsRes.status, 200);
    assert.ok(Array.isArray(statsRes.body.data.salesSeries));
    assert.equal(statsRes.body.data.salesSeries.length, 30);
    assert.ok(statsRes.body.data.salesSeries.some((d) => d.orders >= 1 && d.revenue > 0));
    assert.ok(statsRes.body.data.orders.totalOrders >= 1);

    assert.equal(reportsRes.status, 200);
    assert.ok(Array.isArray(reportsRes.body.data.salesByDay));
    assert.ok(Array.isArray(reportsRes.body.data.inventoryReport));

    assert.equal(brandsRes.status, 200);
    assert.ok(Array.isArray(brandsRes.body.data));

    assert.equal(orderDetailRes.status, 200);
    assert.equal(orderDetailRes.body.data.orderId, createdOrderId);

    assert.equal(customersRes.status, 200);
    assert.ok(customersRes.body.data.length >= 1);
    const firstCustomer = customersRes.body.data[0];
    const custDetailRes = await request(app)
      .get(`/api/v1/admin/customers/${firstCustomer.id || firstCustomer._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(custDetailRes.status, 200);
    assert.equal(custDetailRes.body.data.customer.email, firstCustomer.email);

    // Product duplicate -> draft clone -> delete
    const dupRes = await request(app)
      .post('/api/v1/admin/products/fruits-01/duplicate')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(dupRes.status, 201);
    assert.equal(dupRes.body.data.status, 'draft');
    const dupDelRes = await request(app)
      .delete(`/api/v1/admin/products/${dupRes.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(dupDelRes.status, 200);

    // Category deletion protection + safe reassignment
    const catCreate = await request(app)
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Temp Reassign', image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=600' });
    assert.equal(catCreate.status, 201);
    const tempCatId = catCreate.body.data.id;

    const prodCreate = await request(app)
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Temp Reassign Mango',
        brand: 'FreshCart',
        category: tempCatId,
        price: 120,
        unit: '1 kg',
        stock: 15,
        image: 'https://images.unsplash.com/photo-1553279768-865429fa0078?w=600',
      });
    assert.equal(prodCreate.status, 201);
    const tempProdId = prodCreate.body.data.id;

    const blockedCatDel = await request(app)
      .delete(`/api/v1/admin/categories/${tempCatId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(blockedCatDel.status, 409);

    const safeCatDel = await request(app)
      .delete(`/api/v1/admin/categories/${tempCatId}?reassignTo=fruits`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(safeCatDel.status, 200);
    const reassignedProd = await Product.findOne({ id: tempProdId });
    assert.equal(reassignedProd.category, 'fruits');
    await request(app).delete(`/api/v1/admin/products/${tempProdId}`).set('Authorization', `Bearer ${adminToken}`);

    // Module-level RBAC Admin Team + Self-Escalation Guard + Activity Logs
    const subAdminCreate = await request(app)
      .post('/api/v1/admin/admins')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Catalog Operator',
        email: 'catalog.op@freshcart.demo',
        password: 'Operator@2026',
        permissions: ['catalog'],
      });
    assert.equal(subAdminCreate.status, 201);

    const subLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'catalog.op@freshcart.demo', password: 'Operator@2026' });
    assert.equal(subLogin.status, 200);
    const subToken = subLogin.body.data.accessToken;

    const allowedCatalog = await request(app).get('/api/v1/admin/products').set('Authorization', `Bearer ${subToken}`);
    assert.equal(allowedCatalog.status, 200);
    const forbiddenSettings = await request(app).get('/api/v1/admin/settings').set('Authorization', `Bearer ${subToken}`);
    assert.equal(forbiddenSettings.status, 403);

    const selfEscalate = await request(app)
      .put(`/api/v1/admin/admins/${subAdminCreate.body.data.id}`)
      .set('Authorization', `Bearer ${subToken}`)
      .send({ permissions: ['all'] });
    assert.equal(selfEscalate.status, 403);

    const logsRes = await request(app).get('/api/v1/admin/activity-logs').set('Authorization', `Bearer ${adminToken}`);
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.body.data.some((l) => l.action === 'ADMIN_CREATED'));

    // Maintenance mode blocks checkout cleanly, then restored
    const maintOn = await request(app)
      .put('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ maintenanceMode: true });
    assert.equal(maintOn.status, 200);

    const blockedCheckout = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ id: 'fruits-01', quantity: 1 }],
        customer: {
          name: 'Test Customer',
          email: 'customer.test@freshcart.demo',
          phone: '9876543211',
          address: '10 Residency Rd',
          city: 'Bengaluru',
          state: 'Karnataka',
          pin: '560025',
          payment: 'cod',
        },
        idempotencyKey: 'maint-mode-block-check',
      });
    assert.equal(blockedCheckout.status, 503);

    const maintOff = await request(app)
      .put('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ maintenanceMode: false, storeAvailable: true });
    assert.equal(maintOff.status, 200);
  });

  it('9. Phase 4 Security RBAC, concurrent oversell/double-restore prevention, coupon toggle & full customer->admin workflow', async () => {
    // Low-privilege admin cannot read activity logs or issue financial refunds
    const subLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'catalog.op@freshcart.demo', password: 'Operator@2026' });
    assert.equal(subLogin.status, 200);
    const subToken = subLogin.body.data.accessToken;

    const deniedLogs = await request(app).get('/api/v1/admin/activity-logs').set('Authorization', `Bearer ${subToken}`);
    assert.equal(deniedLogs.status, 403);
    const deniedRefund = await request(app)
      .post(`/api/v1/payments/${createdOrderId}/refund`)
      .set('Authorization', `Bearer ${subToken}`)
      .send({ reason: 'Unauthorized attempt' });
    assert.equal(deniedRefund.status, 403);

    // Concurrent oversell guard: create SKU with stock = 3, attempt 2 concurrent orders for qty = 2 each
    const limitedRes = await request(app)
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Concurrency Peach Box',
        brand: 'FreshCart',
        category: 'fruits',
        price: 199,
        unit: '1 box',
        stock: 3,
        image: 'https://images.unsplash.com/photo-1629828874514-c1e5103f2150?w=600',
      });
    assert.equal(limitedRes.status, 201);
    const limitedId = limitedRes.body.data.id;

    const checkoutBody = (key) => ({
      items: [{ id: limitedId, quantity: 2 }],
      customer: {
        name: 'Race Tester',
        email: 'customer.test@freshcart.demo',
        phone: '9876543211',
        address: '10 Residency Rd',
        city: 'Bengaluru',
        state: 'Karnataka',
        pin: '560025',
        payment: 'cod',
      },
      idempotencyKey: key,
    });

    const [race1, race2] = await Promise.all([
      request(app).post('/api/v1/orders').set('Authorization', `Bearer ${customerToken}`).send(checkoutBody(`race-1-${Date.now()}`)),
      request(app).post('/api/v1/orders').set('Authorization', `Bearer ${customerToken}`).send(checkoutBody(`race-2-${Date.now()}`)),
    ]);

    const raceStatuses = [race1.status, race2.status].sort();
    assert.deepEqual(raceStatuses, [201, 409]);
    const winnerOrder = race1.status === 201 ? race1.body.data : race2.body.data;

    let afterRaceProd = await Product.findOne({ id: limitedId });
    assert.equal(afterRaceProd.stock, 1);

    // Concurrent duplicate cancel must restore stock ONCE only (not double!)
    const [cancel1, cancel2] = await Promise.all([
      request(app).patch(`/api/v1/orders/${winnerOrder.orderId}/cancel`).set('Authorization', `Bearer ${customerToken}`).send({ reason: 'Double tap 1' }),
      request(app).patch(`/api/v1/orders/${winnerOrder.orderId}/cancel`).set('Authorization', `Bearer ${customerToken}`).send({ reason: 'Double tap 2' }),
    ]);
    const cancelStatuses = [cancel1.status, cancel2.status].sort();
    assert.equal(cancelStatuses[0], 200);
    assert.ok([400, 409].includes(cancelStatuses[1]));

    afterRaceProd = await Product.findOne({ id: limitedId });
    assert.equal(afterRaceProd.stock, 3);
    assert.equal(afterRaceProd.stockRestored, undefined);

    // Deactivated coupon blocked for customers
    const deactivateRes = await request(app)
      .patch('/api/v1/admin/coupons/SAVE10/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: false });
    assert.equal(deactivateRes.status, 200);
    const valDeactivated = await request(app)
      .post('/api/v1/coupons/validate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'SAVE10', subtotal: 600 });
    assert.equal(valDeactivated.body.data.valid, false);
    await request(app).patch('/api/v1/admin/coupons/SAVE10/status').set('Authorization', `Bearer ${adminToken}`).send({ active: true });

    // Full end-to-end 21-step journey: Register -> Login -> Cart -> Apply Coupon -> Checkout -> Admin Deliver -> Customer Review
    const e2eEmail = `e2e.${Date.now()}@freshcart.demo`;
    const regE2E = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'E2E Buyer', email: e2eEmail, phone: '9876543219', password: 'BuyerPassword@123' });
    assert.equal(regE2E.status, 201);
    const e2eToken = regE2E.body.data.accessToken;

    const cartPut = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', `Bearer ${e2eToken}`)
      .send({ items: [{ productId: limitedId, unit: '1 box', quantity: 2 }], couponCode: 'SAVE10' });
    assert.equal(cartPut.status, 200);

    const e2eOrderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${e2eToken}`)
      .send({
        items: [{ id: limitedId, unit: '1 box', quantity: 2 }],
        couponCode: 'SAVE10',
        customer: {
          name: 'E2E Buyer',
          email: e2eEmail,
          phone: '9876543219',
          address: '42 Church St',
          city: 'Bengaluru',
          state: 'Karnataka',
          pin: '560001',
          payment: 'cod',
        },
        idempotencyKey: `e2e-journey-${Date.now()}`,
      });
    assert.equal(e2eOrderRes.status, 201);
    const e2eOrderId = e2eOrderRes.body.data.orderId;

    for (const nextStatus of ['packed', 'out_for_delivery', 'delivered']) {
      const stepRes = await request(app)
        .patch(`/api/v1/admin/orders/${e2eOrderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ orderStatus: nextStatus, trackingNumber: 'TRK-E2E-100' });
      assert.equal(stepRes.status, 200);
    }

    const trackRes = await request(app)
      .get(`/api/v1/orders/${e2eOrderId}/track`)
      .set('Authorization', `Bearer ${e2eToken}`);
    assert.equal(trackRes.status, 200);
    assert.equal(trackRes.body.data.orderStatus, 'delivered');
    assert.equal(trackRes.body.data.tracking.trackingNumber, 'TRK-E2E-100');

    const revRes = await request(app)
      .post(`/api/v1/reviews/${limitedId}`)
      .set('Authorization', `Bearer ${e2eToken}`)
      .send({ rating: 5, comment: 'Fresh, sweet peaches delivered fast!' });
    assert.equal(revRes.status, 201);
    assert.equal(revRes.body.data.review.verifiedPurchase, true);

    await request(app).delete(`/api/v1/admin/products/${limitedId}`).set('Authorization', `Bearer ${adminToken}`);
  });

  it('10. Initial Super Admin bootstrap: bcrypt hashing, duplicate/overwrite guard, login & admin password change', async () => {
    // Reject weak or missing credentials before touching DB
    await assert.rejects(
      () => createInitialSuperAdmin({ name: 'Admin', email: 'owner@freshcart.demo', password: 'weak' }),
      /ADMIN_PASSWORD/,
    );

    // Clear existing test admins to verify true empty-admin bootstrap flow cleanly
    await User.deleteMany({ role: 'admin' });
    assert.equal(await User.countDocuments({ role: 'admin' }), 0);

    const bootstrapRes = await createInitialSuperAdmin({
      name: 'Super Store Owner',
      email: 'super.owner@freshcart.demo',
      password: 'SuperOwner@2026',
    });
    assert.equal(bootstrapRes.created, true);
    assert.equal(bootstrapRes.bcryptHashVerified, true);
    assert.equal(bootstrapRes.admin.role, 'admin');
    assert.deepEqual(bootstrapRes.admin.permissions, ['all']);
    assert.equal(bootstrapRes.admin.passwordHash, undefined);

    // Stored hash in MongoDB is bcrypt, never plain text
    const storedOwner = await User.findOne({ email: 'super.owner@freshcart.demo' }).select('+passwordHash');
    assert.ok(storedOwner?.passwordHash?.startsWith('$2'));
    assert.notEqual(storedOwner.passwordHash, 'SuperOwner@2026');

    // Re-running bootstrap with same or different credentials never duplicates or overwrites existing admin password
    const dupRes = await createInitialSuperAdmin({
      name: 'Attempted Overwrite',
      email: 'second.admin@freshcart.demo',
      password: 'DifferentPassword@999',
    });
    assert.equal(dupRes.created, false);
    assert.equal(dupRes.alreadyExists, true);
    assert.equal(await User.countDocuments({ role: 'admin' }), 1);

    const dupDeniedLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'super.owner@freshcart.demo', password: 'DifferentPassword@999' });
    assert.equal(dupDeniedLogin.status, 401);

    // Public APIs & customer tokens cannot access Admin Dashboard
    const customerAdminCheck = await request(app)
      .get('/api/v1/admin/stats')
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(customerAdminCheck.status, 403);

    // Admin login succeeds and issues access to Admin Dashboard
    const superLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'super.owner@freshcart.demo', password: 'SuperOwner@2026' });
    assert.equal(superLogin.status, 200);
    assert.equal(superLogin.body.data.user.passwordHash, undefined);
    const superToken = superLogin.body.data.accessToken;

    const dashOk = await request(app)
      .get('/api/v1/admin/stats')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(dashOk.status, 200);

    // Secure password change validates current password, rejects reuse, rotates password & logs activity
    const badCurrent = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ currentPassword: 'WrongPassword@1', newPassword: 'RotatedSuper@2026' });
    assert.equal(badCurrent.status, 401);

    const reuseSame = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ currentPassword: 'SuperOwner@2026', newPassword: 'SuperOwner@2026' });
    assert.equal(reuseSame.status, 400);

    const changedOk = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ currentPassword: 'SuperOwner@2026', newPassword: 'RotatedSuper@2026' });
    assert.equal(changedOk.status, 200);
    assert.ok(changedOk.body.data.accessToken);

    const pwAuditLog = await ActivityLog.findOne({ action: 'ADMIN_PASSWORD_CHANGED', adminEmail: 'super.owner@freshcart.demo' });
    assert.ok(pwAuditLog);

    const oldPwDenied = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'super.owner@freshcart.demo', password: 'SuperOwner@2026' });
    assert.equal(oldPwDenied.status, 401);

    const newPwOk = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'super.owner@freshcart.demo', password: 'RotatedSuper@2026' });
    assert.equal(newPwOk.status, 200);
  });

  it('11. COD payment confirmation: explicit /collect-cod, combined delivered+COD, duplicate guard, ledger & COD refund', async () => {
    const superLogin2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'super.owner@freshcart.demo', password: 'RotatedSuper@2026' });
    assert.equal(superLogin2.status, 200);
    const superToken2 = superLogin2.body.data.accessToken;

    const createCod = (suffix) =>
      request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          items: [{ id: 'fruits-01', quantity: 1 }],
          customer: {
            name: 'Test Customer',
            email: 'customer.test@freshcart.demo',
            phone: '9876543211',
            address: '10 Residency Rd',
            city: 'Bengaluru',
            state: 'Karnataka',
            pin: '560025',
            payment: 'cod',
          },
          idempotencyKey: `cod-verify-${suffix}-${Date.now()}`,
        });

    const cod1Res = await createCod('direct');
    const cod2Res = await createCod('combined');
    assert.equal(cod1Res.status, 201);
    assert.equal(cod2Res.status, 201);
    const cod1Id = cod1Res.body.data.orderId;
    const cod2Id = cod2Res.body.data.orderId;

    // Customer cannot mark COD paid
    const forbiddenCod = await request(app)
      .post(`/api/v1/admin/orders/${cod1Id}/collect-cod`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ note: 'Self mark attempt' });
    assert.equal(forbiddenCod.status, 403);

    // Explicit COD collection marks paid + creates PaymentTransaction + timeline + audit log
    const collected1 = await request(app)
      .post(`/api/v1/admin/orders/${cod1Id}/collect-cod`)
      .set('Authorization', `Bearer ${superToken2}`)
      .send({ note: 'Cash handed to rider Arun', collectedBy: 'Rider Arun' });
    assert.equal(collected1.status, 200);
    assert.equal(collected1.body.data.paymentStatus, 'paid');
    assert.equal(collected1.body.data.paymentDetails.paymentId, `COD-${cod1Id}`);
    assert.ok(collected1.body.data.tracking.timeline.some((s) => s.status === 'cod_paid'));

    const codTx1 = await PaymentTransaction.findOne({ orderId: cod1Id });
    assert.equal(codTx1?.provider, 'cod');
    assert.equal(codTx1?.status, 'captured');
    assert.equal(codTx1?.amount, cod1Res.body.data.total);

    const codLog = await ActivityLog.findOne({ action: 'COD_PAYMENT_CONFIRMED', entityId: cod1Id });
    assert.ok(codLog);

    // Duplicate COD collection rejected with 409
    const dupCod = await request(app)
      .post(`/api/v1/admin/orders/${cod1Id}/collect-cod`)
      .set('Authorization', `Bearer ${superToken2}`)
      .send({ note: 'Duplicate click' });
    assert.equal(dupCod.status, 409);

    // Combined status update: out_for_delivery -> delivered with codCollected: true
    await request(app)
      .patch(`/api/v1/admin/orders/${cod2Id}/status`)
      .set('Authorization', `Bearer ${superToken2}`)
      .send({ orderStatus: 'out_for_delivery' });

    const deliveredPaid = await request(app)
      .patch(`/api/v1/admin/orders/${cod2Id}/status`)
      .set('Authorization', `Bearer ${superToken2}`)
      .send({ orderStatus: 'delivered', codCollected: true, codNote: 'Collected on doorstep' });
    assert.equal(deliveredPaid.status, 200);
    assert.equal(deliveredPaid.body.data.orderStatus, 'delivered');
    assert.equal(deliveredPaid.body.data.paymentStatus, 'paid');

    // Paid COD order supports admin cash refund recording cleanly
    const codRefund = await request(app)
      .post(`/api/v1/payments/${cod1Id}/refund`)
      .set('Authorization', `Bearer ${superToken2}`)
      .send({ reason: 'Damaged item cash refund' });
    assert.equal(codRefund.status, 200);
    assert.equal(codRefund.body.data.paymentStatus, 'refunded');
  });

  it('12. Vercel serverless handlers normalize /api paths, allow same-domain Host CORS/CSRF, block cross-origin writes, and disable memory DB in production', async () => {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const execFileAsync = promisify(execFile);

    const { default: apiIndexHandler } = await import('../../api/index.js');
    const { normalizeServerlessUrl } = await import('../src/serverless.js');

    assert.equal(normalizeServerlessUrl('/api/index.js?__fc_path=products&limit=250'), '/api/products?limit=250');
    assert.equal(normalizeServerlessUrl('/api/index.js?__fc_path=v1/categories'), '/api/v1/categories');
    assert.equal(normalizeServerlessUrl('/api/index.js?__fc_path='), '/api');
    assert.equal(normalizeServerlessUrl('/health'), '/api/health');

    const apiRootRes = await request((req, res) => apiIndexHandler(req, res))
      .get('/api')
      .set('Host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://freshcart-unified.vercel.app');
    assert.equal(apiRootRes.status, 200);
    assert.equal(apiRootRes.body.success, true);

    const rewrittenProductsRes = await request((req, res) => apiIndexHandler(req, res))
      .get('/api/index.js?__fc_path=products&limit=2')
      .set('Host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://freshcart-unified.vercel.app');
    assert.equal(rewrittenProductsRes.status, 200);
    assert.equal(rewrittenProductsRes.body.success, true);
    assert.equal(rewrittenProductsRes.body.data.length, 2);

    const healthRes = await request((req, res) => apiIndexHandler(req, res))
      .get('/api/health')
      .set('Host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://freshcart-unified.vercel.app');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.body.success, true);
    assert.equal(healthRes.headers['access-control-allow-origin'], 'https://freshcart-unified.vercel.app');

    const rootHealthRes = await request((req, res) => apiIndexHandler(req, res)).get('/health');
    assert.equal(rootHealthRes.status, 200);
    assert.equal(rootHealthRes.body.success, true);

    const productsRes = await request((req, res) => apiIndexHandler(req, res))
      .get('/api/v1/products?limit=2')
      .set('Host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://freshcart-unified.vercel.app');
    assert.equal(productsRes.status, 200);
    assert.equal(productsRes.body.success, true);
    assert.ok(Array.isArray(productsRes.body.data));

    const blockedCrossOrigin = await request((req, res) => apiIndexHandler(req, res))
      .post('/api/v1/auth/login')
      .set('Host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://evil-attacker.example.com')
      .send({ email: 'nobody@example.com', password: 'Password123!' });
    assert.equal(blockedCrossOrigin.status, 403);

    const allowedSameOriginPost = await request((req, res) => apiIndexHandler(req, res))
      .post('/api/index.js?__fc_path=v1/addresses')
      .set('Host', 'freshcart-unified.vercel.app')
      .set('x-forwarded-host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://freshcart-unified.vercel.app')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        label: 'Work',
        fullName: 'Serverless QA User',
        phone: '9876500001',
        street: '101 Vercel Edge Lane',
        city: 'Kochi',
        state: 'Kerala',
        pin: '682001',
        isDefault: false,
      });
    assert.equal(allowedSameOriginPost.status, 201);
    assert.ok(Array.isArray(allowedSameOriginPost.body.data));
    const createdAddr = allowedSameOriginPost.body.data.find((a) => a.street === '101 Vercel Edge Lane');
    const createdAddrId = createdAddr?.id;
    assert.ok(createdAddrId);

    const putAddress = await request((req, res) => apiIndexHandler(req, res))
      .put(`/api/v1/addresses/${createdAddrId}`)
      .set('Host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://freshcart-unified.vercel.app')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        label: 'Work',
        fullName: 'Serverless QA User',
        phone: '9876500001',
        street: '101 Vercel Edge Lane',
        city: 'Kozhikode',
        state: 'Kerala',
        pin: '673001',
        isDefault: false,
      });
    assert.equal(putAddress.status, 200);
    const updatedAddr = putAddress.body.data.find((a) => a.id === createdAddrId);
    assert.equal(updatedAddr?.city, 'Kozhikode');

    const patchDefaultAddress = await request((req, res) => apiIndexHandler(req, res))
      .patch(`/api/v1/addresses/${createdAddrId}/default`)
      .set('Host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://freshcart-unified.vercel.app')
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(patchDefaultAddress.status, 200);
    const defaultAddr = patchDefaultAddress.body.data.find((a) => a.id === createdAddrId);
    assert.equal(defaultAddr?.isDefault, true);

    const deleteAddress = await request((req, res) => apiIndexHandler(req, res))
      .delete(`/api/v1/addresses/${createdAddrId}`)
      .set('Host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://freshcart-unified.vercel.app')
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(deleteAddress.status, 200);
    assert.equal(deleteAddress.body.data.some((a) => a.id === createdAddrId), false);

    const adminLoginRes = await request((req, res) => apiIndexHandler(req, res))
      .post('/api/v1/auth/login')
      .set('Host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://freshcart-unified.vercel.app')
      .send({ email: 'super.owner@freshcart.demo', password: 'RotatedSuper@2026' });
    assert.equal(adminLoginRes.status, 200);
    const freshAdminToken = adminLoginRes.body.data.accessToken;

    // Reject forged binary uploads purely in memory without writing disk files
    const spoofedUpload = await request((req, res) => apiIndexHandler(req, res))
      .post('/api/v1/uploads/single')
      .set('Host', 'freshcart-unified.vercel.app')
      .set('Origin', 'https://freshcart-unified.vercel.app')
      .set('Authorization', `Bearer ${freshAdminToken}`)
      .field('type', 'product')
      .attach('image', Buffer.from('not-a-real-image'), { filename: 'bad.png', contentType: 'image/png' });
    assert.equal(spoofedUpload.status, 400);

    // Production / Vercel runtime forces USE_MEMORY_DB=false and requires real MONGODB_URI
    const { stdout: guardOut } = await execFileAsync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        "const { env } = await import('./src/config/env.js'); const { connectDB } = await import('./src/config/db.js'); let err = ''; try { await connectDB(); } catch (e) { err = e.message; } console.log(JSON.stringify({ isProd: env.isProd, isVercel: env.isVercel, useMemoryDb: env.useMemoryDb, mongoUri: env.mongoUri, err }));",
      ],
      {
        cwd: path.resolve(import.meta.dirname, '..'),
        env: {
          ...process.env,
          NODE_ENV: 'production',
          VERCEL: '1',
          USE_MEMORY_DB: 'true',
          MONGODB_URI: '',
        },
      },
    );
    const guard = JSON.parse(guardOut.trim());
    assert.equal(guard.isProd, true);
    assert.equal(guard.isVercel, true);
    assert.equal(guard.useMemoryDb, false);
    assert.equal(guard.mongoUri || '', '');
    assert.match(guard.err, /In-memory database mode is strictly disabled/i);
  });

  it('13. Batched 24-item checkout & cancel restore normalize formatted phone/PIN and execute atomically via bulkWrite', async () => {
    const activeProds = await Product.find({ status: 'active', stock: { $gte: 5 } }).limit(24);
    assert.equal(activeProds.length, 24);
    const beforeStock = new Map(activeProds.map((p) => [p.id, p.stock]));

    const bulkRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: activeProds.map((p) => ({ id: p.id, unit: p.unit, quantity: 1 })),
        customer: {
          name: 'Bulk Basket User',
          email: 'customer.test@freshcart.demo',
          phone: '+91 98765 43210',
          address: '42 Batch Checkout Ave',
          city: 'Kochi',
          state: 'Kerala',
          pin: '682 001',
          payment: 'cod',
        },
        idempotencyKey: `bulk-24-${Date.now()}`,
      });
    assert.equal(bulkRes.status, 201);
    const bulkOrderId = bulkRes.body.data.orderId;
    assert.equal(bulkRes.body.data.items.length, 24);
    assert.equal(bulkRes.body.data.customer.phone, '9876543210');
    assert.equal(bulkRes.body.data.shippingAddress.pin, '682001');

    const afterReserve = await Product.find({ id: { $in: activeProds.map((p) => p.id) } });
    for (const prod of afterReserve) {
      assert.equal(prod.stock, beforeStock.get(prod.id) - 1);
    }
    const reservedCount = await InventoryTransaction.countDocuments({ orderId: bulkOrderId, type: 'order_reserved' });
    assert.equal(reservedCount, 24);

    const cancelBulk = await request(app)
      .patch(`/api/v1/orders/${bulkOrderId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Verify batch restore' });
    assert.equal(cancelBulk.status, 200);

    const afterRestore = await Product.find({ id: { $in: activeProds.map((p) => p.id) } });
    for (const prod of afterRestore) {
      assert.equal(prod.stock, beforeStock.get(prod.id));
    }
    const cancelledCount = await InventoryTransaction.countDocuments({ orderId: bulkOrderId, type: 'order_cancelled' });
    assert.equal(cancelledCount, 24);
  });
});
