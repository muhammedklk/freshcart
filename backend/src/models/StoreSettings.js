import mongoose from 'mongoose';

const deliverySlotSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    window: { type: String, required: true },
    active: { type: Boolean, default: true },
  },
  { _id: false },
);

const storeSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    storeName: { type: String, default: 'FreshCart' },
    storeLogo: { type: String, default: '' },
    supportEmail: { type: String, default: 'support@freshcart.demo' },
    supportPhone: { type: String, default: '+91 80 4123 9000' },
    currency: { type: String, default: 'INR' },
    storeAvailable: { type: Boolean, default: true },
    maintenanceMode: { type: Boolean, default: false },
    deliveryFee: { type: Number, default: 59, min: 0 },
    freeDeliveryThreshold: { type: Number, default: 799, min: 0 },
    expressEtaMinutes: { type: Number, default: 45, min: 5 },
    minimumOrderAmount: { type: Number, default: 0, min: 0 },
    autoDiscountThreshold: { type: Number, default: 999, min: 0 },
    autoDiscountAmount: { type: Number, default: 60, min: 0 },
    taxRate: { type: Number, default: 0, min: 0, max: 50 },
    taxIncludedInPrice: { type: Boolean, default: true },
    returnWindowHours: { type: Number, default: 24, min: 1 },
    lowStockThreshold: { type: Number, default: 8, min: 1 },
    serviceableCities: {
      type: [String],
      default: ['Bengaluru', 'Mumbai', 'Delhi', 'Chennai', 'Hyderabad', 'Kochi', 'Pune'],
    },
    serviceablePinPrefixes: {
      type: [String],
      default: ['560', '400', '110', '600', '500', '682', '411'],
    },
    deliverySlots: {
      type: [deliverySlotSchema],
      default: [
        { id: 'express-45', label: 'Express 45-min', window: 'Within 45 mins', active: true },
        { id: 'morning-slot', label: 'Morning slot', window: '7:00 AM – 10:00 AM', active: true },
        { id: 'evening-slot', label: 'Evening slot', window: '5:00 PM – 8:00 PM', active: true },
      ],
    },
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

export const StoreSettings = mongoose.model('StoreSettings', storeSettingsSchema);

