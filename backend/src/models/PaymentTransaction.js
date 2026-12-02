import mongoose from 'mongoose';

const paymentTransactionSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderId: { type: String, required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: String, enum: ['razorpay', 'stripe', 'upi', 'cod'], required: true },
    providerOrderId: { type: String, unique: true, sparse: true },
    providerPaymentId: { type: String, index: true, default: '' },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['created', 'authorized', 'captured', 'failed', 'refunded', 'partially_refunded'],
      default: 'created',
      index: true,
    },
    signatureVerified: { type: Boolean, default: false },
    failureReason: { type: String, default: '' },
    processedWebhookEventIds: { type: [String], default: [] },
    webhookEvents: { type: [mongoose.Schema.Types.Mixed], default: [] },
    refunds: [
      {
        refundId: String,
        amount: Number,
        reason: String,
        status: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret.__v;
        return ret;
      },
    },
  },
);

export const PaymentTransaction = mongoose.model('PaymentTransaction', paymentTransactionSchema);

