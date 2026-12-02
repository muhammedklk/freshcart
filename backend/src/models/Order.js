import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productId: { type: String, required: true },
    slug: { type: String, default: '' },
    sku: { type: String, default: '' },
    name: { type: String, required: true },
    image: { type: String, default: '' },
    unit: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
    originalPrice: { type: Number, min: 0, default: null },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const trackingEventSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    label: { type: String, required: true },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    orderId: { type: String, required: true, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customer: {
      name: { type: String, required: true, trim: true },
      email: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
    },
    items: { type: [orderItemSchema], required: true },
    shippingAddress: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      street: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pin: { type: String, required: true },
      instructions: { type: String, default: '' },
    },
    address: { type: String, required: true },
    subtotal: { type: Number, required: true, min: 0 },
    itemSavings: { type: Number, default: 0, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    autoDiscount: { type: Number, default: 0, min: 0 },
    couponDiscount: { type: Number, default: 0, min: 0 },
    couponCode: { type: String, default: '' },
    delivery: { type: Number, default: 0, min: 0 },
    deliveryFee: { type: Number, default: 0, min: 0 },
    deliverySlot: { type: String, default: 'express-45' },
    taxRate: { type: Number, default: 0, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    payment: { type: String, enum: ['cod', 'upi', 'online'], default: 'cod' },
    paymentMethod: { type: String, enum: ['cod', 'upi', 'online'], default: 'cod' },
    paymentProvider: { type: String, default: 'cod' },
    paymentStatus: {
      type: String,
      enum: ['pending', 'authorized', 'paid', 'failed', 'refunded', 'partially_refunded'],
      default: 'pending',
      index: true,
    },
    paymentDetails: {
      providerOrderId: { type: String, default: '' },
      paymentId: { type: String, default: '' },
      signatureVerified: { type: Boolean, default: false },
      verifiedAt: { type: Date },
      failureReason: { type: String, default: '' },
      refundId: { type: String, default: '' },
      refundedAmount: { type: Number, default: 0 },
    },
    orderStatus: {
      type: String,
      enum: [
        'pending',
        'confirmed',
        'processing',
        'preparing',
        'packed',
        'shipped',
        'out_for_delivery',
        'delivered',
        'cancelled',
        'returned',
        'refunded',
      ],
      default: 'preparing',
      index: true,
    },
    status: { type: String, default: 'Preparing your order' },
    returnRequest: {
      status: {
        type: String,
        enum: ['none', 'requested', 'approved', 'rejected', 'completed'],
        default: 'none',
      },
      reason: { type: String, default: '' },
      items: [{ productId: String, quantity: Number }],
      requestedAt: { type: Date },
      reviewedAt: { type: Date },
      adminNote: { type: String, default: '' },
    },
    tracking: {
      courier: { type: String, default: 'FreshCart Express Local' },
      trackingNumber: { type: String, default: '' },
      estimatedDelivery: { type: Date },
      timeline: { type: [trackingEventSchema], default: [] },
    },
    idempotencyKey: { type: String, index: true },
    stockRestored: { type: Boolean, default: false },
    date: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

export const Order = mongoose.model('Order', orderSchema);

