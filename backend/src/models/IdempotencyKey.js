import mongoose from 'mongoose';

const idempotencyKeySchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    scope: { type: String, default: 'checkout' },
    status: { type: String, enum: ['in_progress', 'completed', 'failed'], default: 'in_progress' },
    orderId: { type: String, default: '' },
    responsePayload: { type: mongoose.Schema.Types.Mixed, default: null },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) },
  },
  { timestamps: true },
);

idempotencyKeySchema.index({ key: 1, user: 1, scope: 1 }, { unique: true });
idempotencyKeySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const IdempotencyKey = mongoose.model('IdempotencyKey', idempotencyKeySchema);

