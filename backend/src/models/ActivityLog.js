import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    adminName: { type: String, required: true, trim: true },
    adminEmail: { type: String, required: true, trim: true },
    action: { type: String, required: true, trim: true, index: true },
    entity: { type: String, required: true, trim: true, index: true },
    entityId: { type: String, default: '', trim: true, index: true },
    summary: { type: String, required: true, trim: true, maxlength: 500 },
    changes: { type: mongoose.Schema.Types.Mixed, default: null },
    ipAddress: { type: String, default: '' },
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

activityLogSchema.index({ createdAt: -1 });
activityLogSchema.index({ entity: 1, action: 1, createdAt: -1 });

export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);

