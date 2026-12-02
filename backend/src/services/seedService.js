import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { banners as frontendBanners, coupons as frontendCoupons, seedReviews } from '../../../src/data/catalogMeta.js';
import { brands as frontendBrands, categories as frontendCategories, products as frontendProducts } from '../../../src/data/products.js';
import { Address } from '../models/Address.js';
import { Banner } from '../models/Banner.js';
import { Brand } from '../models/Brand.js';
import { Category } from '../models/Category.js';
import { Coupon } from '../models/Coupon.js';
import { InventoryTransaction } from '../models/InventoryTransaction.js';
import { Product } from '../models/Product.js';
import { Review } from '../models/Review.js';
import { User } from '../models/User.js';
import { getStoreSettings } from './storeSettingsService.js';

export async function seedDatabase({ seedUsers = true } = {}) {
  await getStoreSettings();

  const categoryMap = new Map();
  for (const cat of frontendCategories) {
    const doc = await Category.findOneAndUpdate(
      { id: cat.id },
      {
        $set: {
          id: cat.id,
          name: cat.name,
          slug: cat.slug,
          description: cat.description,
          image: cat.image,
          icon: cat.icon,
          displayOrder: cat.displayOrder,
          status: cat.status,
        },
      },
      { upsert: true, new: true },
    );
    categoryMap.set(cat.id, doc);
  }

  const brandMap = new Map();
  for (const brand of frontendBrands) {
    const doc = await Brand.findOneAndUpdate(
      { id: brand.id },
      {
        $set: {
          id: brand.id,
          name: brand.name,
          slug: brand.slug,
          description: `${brand.name} groceries and everyday pantry staples.`,
          status: brand.status,
        },
      },
      { upsert: true, new: true },
    );
    brandMap.set(brand.id, doc);
  }

  const hasSeedLedger = await InventoryTransaction.exists({ type: 'seed' });
  const productMap = new Map();
  const seedLedgerEntries = [];

  for (const p of frontendProducts) {
    const categoryDoc = categoryMap.get(p.category);
    const brandDoc = brandMap.get(p.brandId);
    const doc = await Product.findOneAndUpdate(
      { id: p.id },
      {
        $set: {
          id: p.id,
          name: p.name,
          slug: p.slug,
          sku: p.sku,
          brandRef: brandDoc?._id,
          brand: p.brand,
          brandId: p.brandId,
          categoryRef: categoryDoc?._id,
          category: p.category,
          categoryId: p.categoryId,
          description: p.description,
          shortDescription: p.shortDescription || p.description,
          image: p.image,
          images: p.images,
          price: p.price,
          originalPrice: p.originalPrice,
          discount: p.discount,
          badge: p.badge,
          weight: p.unit,
          unit: p.unit,
          variants: p.variants,
          stock: p.stock,
          stockQuantity: p.stock,
          availability: p.availability,
          rating: p.rating,
          reviewCount: p.reviewCount,
          reviews: p.reviews,
          featured: p.featured,
          bestseller: p.bestseller,
          isNew: p.isNew,
          trending: p.trending,
          specs: p.specs,
          status: p.status,
        },
      },
      { upsert: true, new: true },
    );
    productMap.set(p.id, doc);

    if (!hasSeedLedger) {
      seedLedgerEntries.push({
        product: doc._id,
        productId: doc.id,
        sku: doc.sku,
        type: 'seed',
        quantityDelta: doc.stock,
        previousStock: 0,
        newStock: doc.stock,
        reason: 'Initial catalog import',
      });
    }
  }

  if (seedLedgerEntries.length) {
    await InventoryTransaction.insertMany(seedLedgerEntries);
  }

  for (const coupon of frontendCoupons) {
    await Coupon.findOneAndUpdate(
      { code: coupon.code },
      { $set: coupon },
      { upsert: true, new: true },
    );
  }

  for (let i = 0; i < frontendBanners.length; i += 1) {
    const b = frontendBanners[i];
    await Banner.findOneAndUpdate(
      { id: b.id },
      {
        $set: {
          ...b,
          description: b.copy || '',
          link: b.ctaTo || '/shop',
          displayOrder: i + 1,
        },
      },
      { upsert: true, new: true },
    );
  }

  let reviewCountSeeded = 0;
  for (const [productId, reviews] of Object.entries(seedReviews)) {
    const productDoc = productMap.get(productId);
    if (!productDoc) continue;
    for (const r of reviews) {
      await Review.findOneAndUpdate(
        { id: r.id },
        {
          $set: {
            id: r.id,
            product: productDoc._id,
            productId,
            author: r.author,
            rating: r.rating,
            date: r.date,
            comment: r.comment,
            verifiedPurchase: true,
            status: 'approved',
          },
        },
        { upsert: true, new: true },
      );
      reviewCountSeeded += 1;
    }
  }

  if (seedUsers) {
    const anyAdmin = await User.findOne({ role: 'admin' }).sort({ createdAt: 1 });
    if (!anyAdmin) {
      const bootstrapEmail = env.initialAdmin.email || env.seedAdmin.email;
      const bootstrapPassword = env.initialAdmin.password || env.seedAdmin.password;
      const bootstrapName = env.initialAdmin.name || 'FreshCart Admin';

      if (bootstrapEmail && bootstrapPassword) {
        const passwordHash = await bcrypt.hash(bootstrapPassword, 12);
        await User.create({
          name: bootstrapName,
          email: bootstrapEmail.toLowerCase(),
          phone: '',
          passwordHash,
          role: 'admin',
          permissions: ['all'],
          status: 'active',
          emailVerified: true,
        });
      }
    } else if (!anyAdmin.permissions?.length) {
      anyAdmin.permissions = ['all'];
      await anyAdmin.save();
    }

    if (!env.isProd) {
      const demoEmail = 'meera@freshcart.demo';
    let demoUser = await User.findOne({ email: demoEmail });
    if (!demoUser) {
      const passwordHash = await bcrypt.hash('FreshCart@123', 12);
      demoUser = await User.create({
        name: 'Meera Krishnan',
        email: demoEmail,
        phone: '9876543210',
        passwordHash,
        role: 'customer',
        status: 'active',
        emailVerified: true,
        addresses: [
          {
            id: 'addr-demo-home',
            label: 'Home',
            fullName: 'Meera Krishnan',
            phone: '9876543210',
            street: '24 Indiranagar 100ft Rd',
            city: 'Bengaluru',
            state: 'Karnataka',
            pin: '560038',
            instructions: 'Leave at reception desk',
            isDefault: true,
          },
        ],
      });
    }

    await Address.findOneAndUpdate(
      { id: 'addr-demo-home' },
      {
        $set: {
          id: 'addr-demo-home',
          user: demoUser._id,
          label: 'Home',
          type: 'home',
          fullName: 'Meera Krishnan',
          phone: '9876543210',
          street: '24 Indiranagar 100ft Rd',
          city: 'Bengaluru',
          state: 'Karnataka',
          pin: '560038',
          instructions: 'Leave at reception desk',
          isDefault: true,
        },
      },
      { upsert: true, new: true },
    );
    }
  }

  return {
    categories: categoryMap.size,
    brands: brandMap.size,
    products: productMap.size,
    coupons: frontendCoupons.length,
    banners: frontendBanners.length,
    reviews: reviewCountSeeded,
  };
}
