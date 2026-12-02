import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    audience: { type: String, enum: ['customer', 'admin'], default: 'customer', index: true },
    channel: { type: String, enum: ['in_app', 'email', 'both'], default: 'both' },
    type: {
      type: String,
      enum: [
        'registration',
        'email_verification',
        'password_reset',
        'order_confirmation',
        'order_status',
        'payment_confirmation',
        'order_cancelled',
        'return_update',
        'refund_update',
        'low_stock_alert',
      ],
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    recipientEmail: { type: String, default: '' },
    deliveryStatus: { type: String, enum: ['sent', 'queued_fallback', 'failed', 'in_app_only'], default: 'in_app_only' },
    providerNote: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    read: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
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

notificationSchema.index({ user: 1, read: 1, createdAt: -1 });
notificationSchema.index({ audience: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);

