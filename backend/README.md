# FreshCart Backend API

Complete, modular REST API backend for FreshCart built with Node.js, Express, MongoDB, Mongoose, JWT rotation, bcrypt (`^6.0.0`), Zod (`^4.6.7`), Helmet, CORS allowlist, Multer (`^2.0.1`) + Cloudinary, Nodemailer (`^10.6.1`), and configurable Razorpay payment verification.

---

## Project Architecture

```text
backend/
  scripts/
    seed.js                 # Idempotent importer for catalog, categories, brands, banners, coupons, reviews, delivery settings & dev users
  src/
    config/                 # env validation, MongoDB / MemoryReplSet connector, Cloudinary SDK, CORS allowlist
    controllers/            # Request handlers & response envelopes (incl. admin, cart, delivery, notifications, orders, payments, reviews, uploads, users)
    middleware/             # JWT auth, RBAC, CSRF origin guard, Zod validation, rate limits, NoSQL sanitization, Multer upload, global error handler
    models/                 # 14+ collections/models (User, Product, Category, Brand, Cart, Wishlist, Address, Order, Review, Coupon, Banner, InventoryTransaction, Notification, PaymentTransaction, StoreSettings, MediaAsset, IdempotencyKey)
    routes/                 # Versioned REST modules mounted at both /api/v1 and /api
    services/               # Token rotation, server-side pricing/tax/delivery, ACID inventory & order lifecycle, Razorpay gateway & webhooks, Cloudinary media lifecycle, notifications, store settings, seed
    uploads/                # Temporary staging cleaned automatically on success/error
    validators/             # Zod input schemas
    utils/                  # ApiError, ApiResponse, asyncHandler, pagination, slug, transaction helper
    app.js
    server.js
  tests/
    api.test.js             # End-to-end API, security, lifecycle, transaction, webhook & admin test suite
  package.json
```

---

## Database Setup

1. **Local MongoDB Community Server**:
   Run MongoDB on `127.0.0.1:27017`, create `backend/.env` using the variables below, and set `MONGODB_URI=mongodb://127.0.0.1:27017/freshcart` and `USE_MEMORY_DB=false`.
2. **MongoDB Atlas (Production Recommended)**:
   Set `MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/freshcart?retryWrites=true&w=majority`. Replica set clusters enable native ACID multi-document MongoDB transactions automatically; single-node local instances fall back safely via atomic conditional stock updates (`stock: { $gte: qty }`).
3. **Embedded MongoDB Replica Set (Local Dev Without System `mongod`)**:
   Run `npm run dev:memory` (`USE_MEMORY_DB=true`), which launches an embedded replica set via `mongodb-memory-server` and auto-seeds catalog data on startup (data resets on exit).

---

## Environment Configuration (`backend/.env`)

| Variable | Purpose | External Credentials Needed? |
|---|---|---|
| `PORT`, `NODE_ENV`, `CLIENT_URL` | Port, environment mode, comma-separated CORS & CSRF allowed origins | No |
| `MONGODB_URI`, `USE_MEMORY_DB` | MongoDB connection string / embedded memory server toggle | Atlas credentials if remote |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Cryptographic signing keys (required >=16 chars in production) | Generate secure random secrets |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Production media hosting for uploads/replacements/deletions | **Yes** (`503` returned if unset) |
| `PAYMENT_PROVIDER`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Online/UPI payment order creation, HMAC verification, webhooks & refunds | **Yes** for online/UPI capture & refunds (COD works locally) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Outbound transactional emails (welcome, verification, reset, orders, refunds) | **Yes** for real SMTP delivery (falls back cleanly to persisted in-app notifications & `queued_fallback` status when unset) |

---

## Seed & Run Instructions

```bash
# 1. Install backend & frontend dependencies
cd backend && npm install
cd .. && npm install

# 2. Create root .env and backend/.env using the Environment Configuration table above

# 3. Seed MongoDB catalog & demo data (requires running MONGODB_URI)
cd backend && npm run seed

# 4. Create the initial Super Admin account from backend/.env (ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD)
npm run create-admin

# 5. Run Backend
npm run dev          # Standard MongoDB from backend/.env
npm run dev:memory   # Embedded MongoDB replica set + auto-seed

# 6. Run Frontend against Backend
# In root .env: VITE_API_BASE_URL=http://localhost:5000/api and VITE_USE_MOCK_API=false
npm run dev

# 7. Run Backend Automated Tests
cd backend && npm test
```

Initial Super Admin setup uses `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME` configured in `backend/.env` via `npm run create-admin`. Duplicate admin creation and automatic password overwrites are blocked.

---

## Production Deployment Notes

1. Set `NODE_ENV=production` along with strong 64+ character `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (`env.js` throws at startup if weak/missing in production).
2. Set `USE_MEMORY_DB=false` and point `MONGODB_URI` to a MongoDB Atlas replica set.
3. Configure HTTPS reverse proxy (Nginx/Cloudflare/Render/Railway) so HTTP-only `SameSite=Lax; Secure` refresh cookies transmit safely; set `CLIENT_URL` to exact production HTTPS origin(s).
4. Configure Cloudinary, Razorpay, and SMTP credentials, then run `npm run seed` once and start via `npm start`.

---

## Complete API Reference (`/api` and `/api/v1`)

Standard response contract: `{ "success": true, "message": "...", "data": ..., "pagination": { "page", "limit", "total", "totalPages" } }`

### Auth (`/api/v1/auth`)
- `POST /register` — Registers `customer` account (`bcrypt` hash), issues access JWT + HTTP-only refresh cookie, queues welcome notification
- `POST /login` — Authenticates active account, enforces failed-attempt lockout cooldown (`429` after 5 failures), rotates session tokens
- `POST /refresh` — Rotates HTTP-only refresh token cleanly with replay reuse detection
- `POST /logout` — Revokes refresh token hash and clears cookie
- `POST /verify-email`, `POST /resend-verification` — Email token verification lifecycle
- `POST /forgot-password`, `POST /reset-password`, `POST /change-password` — Secure reset tokens (hashed in DB, never leaked in API responses) & session invalidation
- `GET /me` — Current authenticated user profile

### Catalog, Coupons, Reviews & Delivery (`/api/v1`)
- `GET /products` (`query`, `category`, `brand`, `minPrice`, `maxPrice`, `minRating`, `availability`, `featuredOnly`, `bestseller`, `isNew`, `trending`, `sort`, `page`, `limit`), `GET /products/featured`, `GET /products/bestsellers`, `GET /products/new-arrivals`, `GET /products/slug/:slug`, `GET /products/:idOrSlug`, `GET /products/:idOrSlug/related`, `GET /products/:idOrSlug/availability`
- `GET /categories`, `GET /categories/:slug`, `GET /categories/:slug/products`
- `GET /brands`, `GET /brands/:slug/products`
- `GET /banners`
- `GET /coupons`, `POST /coupons/validate`, `POST /coupons/apply`
- `GET /reviews/:productId`, `POST /reviews/:productId` (verified-purchase lookup), `PUT /reviews/item/:reviewId`, `DELETE /reviews/item/:reviewId`
- `GET /delivery/settings`, `GET /delivery/check?pin=&city=`

### Account, Cart, Wishlist, Orders, Payments & Notifications
- `GET/PUT /users/profile`, `PUT /users/settings`, `PATCH /users/status`
- `GET/POST /addresses`, `PUT/DELETE /addresses/:id`, `PATCH /addresses/:id/default`
- `GET/PUT/DELETE /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:itemKey`, `POST/DELETE /cart/coupon`
- `GET/PUT/DELETE /wishlist`, `POST/DELETE /wishlist/:productId`, `POST /wishlist/move-to-cart/:productId`
- `POST /orders` (transactional inventory reservation + `Idempotency-Key` protection + server tax/delivery/discount math), `GET /orders`, `GET /orders/:orderId`, `GET /orders/:orderId/track`, `PATCH /orders/:orderId/cancel`, `POST /orders/:orderId/return`
- `GET /payments/history`, `GET /payments/:orderId`, `POST /payments/create-order`, `POST /payments/verify`, `POST /payments/webhook` (HMAC verified + duplicate event ID protection)
- `GET /notifications`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read`
- `POST /uploads/single`, `POST /uploads/multiple`, `POST /uploads/replace`, `DELETE /uploads`

### Protected Admin API (`/api/v1/admin`, `role === 'admin'`)
- `GET /stats` — Orders, revenue, low/out-of-stock products, customers & unread alert counts
- `GET/POST /products`, `POST /products/bulk`, `PUT/DELETE /products/:id`, `PATCH /products/:id/stock`
- `POST/PUT/DELETE /categories`, `PATCH /categories/reorder`
- `POST/PUT/DELETE /brands`
- `GET/POST/PUT/DELETE /banners`, `PATCH /banners/:id/status`
- `GET /orders`, `PATCH /orders/:orderId/status` (enforces `ALLOWED_STATUS_TRANSITIONS`), `PATCH /orders/:orderId/return` (restores stock inside transaction)
- `GET /inventory` — Immutable `InventoryTransaction` audit history
- `GET /payments`, `POST /api/payments/:orderId/refund`
- `GET /customers`, `PATCH /customers/:id/status`
- `GET /reviews`, `PATCH/DELETE /reviews/:id`
- `GET/POST/PUT/DELETE /coupons`
- `GET /notifications`, `PATCH /notifications/:id/read`
- `GET/PUT /delivery`, `GET/PUT /settings` — Live delivery zones, thresholds, fees, slots & tax configuration
- `POST /media/cleanup-orphans` — Deletes only unreferenced Cloudinary `MediaAsset` items
