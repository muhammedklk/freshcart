import mongoose from 'mongoose';
import { slugify } from '../utils/slug.js';

const categorySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true, default: '' },
    image: { type: String, required: true, trim: true },
    icon: { type: String, trim: true, default: 'Leaf' },
    displayOrder: { type: Number, default: 1 },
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

categorySchema.pre('validate', function onValidate(next) {
  if (!this.slug && this.name) this.slug = slugify(this.name);
  if (!this.id && this.slug) this.id = this.slug;
  next();
});

export const Category = mongoose.model('Category', categorySchema);

