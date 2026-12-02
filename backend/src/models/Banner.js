import mongoose from 'mongoose';

const bannerSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true },
    placement: { type: String, default: 'hero', trim: true },
    eyebrow: { type: String, default: '' },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, default: '' },
    italicTitle: { type: String, default: '' },
    description: { type: String, default: '' },
    copy: { type: String, default: '' },
    image: { type: String, default: '' },
    mobileImage: { type: String, default: '' },
    link: { type: String, default: '/shop' },
    ctaTo: { type: String, default: '/shop' },
    ctaLabel: { type: String, default: 'Shop now' },
    promoCode: { type: String, default: '' },
    promoDiscountText: { type: String, default: '' },
    promoSubtext: { type: String, default: '' },
    badgeTop: { type: String, default: '' },
    badgeValue: { type: String, default: '' },
    badgeUnit: { type: String, default: '' },
    badgeBottom: { type: String, default: '' },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    displayOrder: { type: Number, default: 1, index: true },
    active: { type: Boolean, default: true, index: true },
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

bannerSchema.pre('validate', function onValidate(next) {
  if (!this.description && this.copy) this.description = this.copy;
  if (!this.copy && this.description) this.copy = this.description;
  if (!this.link && this.ctaTo) this.link = this.ctaTo;
  if (!this.ctaTo && this.link) this.ctaTo = this.link;
  next();
});

export const Banner = mongoose.model('Banner', bannerSchema);

