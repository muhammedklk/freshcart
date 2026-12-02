import mongoose from 'mongoose';
import { slugify } from '../utils/slug.js';

const brandSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    logo: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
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

brandSchema.pre('validate', function onValidate(next) {
  if (!this.slug && this.name) this.slug = slugify(this.name);
  if (!this.id && this.slug) this.id = this.slug;
  next();
});

export const Brand = mongoose.model('Brand', brandSchema);

