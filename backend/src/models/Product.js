import mongoose from 'mongoose';
import { slugify } from '../utils/slug.js';

const variantSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    originalPrice: { type: Number, min: 0, default: null },
  },
  { _id: false },
);

const productSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    brandRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', index: true },
    brand: { type: String, required: true, trim: true },
    brandId: { type: String, required: true, lowercase: true, trim: true, index: true },
    categoryRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', index: true },
    category: { type: String, required: true, lowercase: true, trim: true, index: true },
    categoryId: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, trim: true, default: '' },
    shortDescription: { type: String, trim: true, default: '', maxlength: 300 },
    image: { type: String, required: true, trim: true },
    images: { type: [String], default: [] },
    price: { type: Number, required: true, min: 0, index: true },
    originalPrice: { type: Number, min: 0, default: null },
    discount: { type: Number, min: 0, max: 100, default: 0 },
    badge: { type: String, trim: true },
    weight: { type: String, trim: true, default: '' },
    unit: { type: String, required: true, trim: true },
    variants: { type: [variantSchema], default: [] },
    stock: { type: Number, required: true, min: 0, default: 0 },
    stockQuantity: { type: Number, required: true, min: 0, default: 0 },
    availability: { type: String, enum: ['In stock', 'Low stock', 'Out of stock'], default: 'In stock' },
    rating: { type: Number, min: 0, max: 5, default: 4.5, index: true },
    reviewCount: { type: Number, min: 0, default: 0 },
    reviews: { type: Number, min: 0, default: 0 },
    featured: { type: Boolean, default: false, index: true },
    bestseller: { type: Boolean, default: false, index: true },
    isNew: { type: Boolean, default: false },
    trending: { type: Boolean, default: false },
    specs: {
      brand: { type: String, default: '' },
      netWeight: { type: String, default: '' },
      shelfLife: { type: String, default: '' },
      storage: { type: String, default: '' },
      origin: { type: String, default: '' },
    },
    status: { type: String, enum: ['active', 'inactive', 'draft'], default: 'active', index: true },
  },
  {
    timestamps: true,
    suppressReservedKeysWarning: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

productSchema.index({ name: 'text', brand: 'text', description: 'text', category: 'text' });

productSchema.pre('validate', function onValidate(next) {
  if (!this.slug && this.name) this.slug = slugify(this.name);
  if (!this.id && this.slug) this.id = this.slug;
  if (this.brand && !this.brandId) this.brandId = slugify(this.brand);
  if (this.category && !this.categoryId) this.categoryId = slugify(this.category);
  if (!this.weight && this.unit) this.weight = this.unit;
  if (!this.images?.length && this.image) this.images = [this.image];

  const stockNum = Number.isFinite(this.stock) ? this.stock : this.stockQuantity;
  this.stock = Math.max(0, stockNum ?? 0);
  this.stockQuantity = this.stock;
  if (!this.isModified('availability') || !this.availability) {
    this.availability = this.stock <= 0 ? 'Out of stock' : this.stock <= 8 ? 'Low stock' : 'In stock';
  }

  if (this.originalPrice && this.originalPrice > this.price) {
    this.discount = Math.round((1 - this.price / this.originalPrice) * 100);
    if (!this.badge) this.badge = `${this.discount}% off`;
  } else {
    this.discount = 0;
  }

  next();
});

export const Product = mongoose.model('Product', productSchema);

