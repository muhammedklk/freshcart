import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Eye } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { AddButton, Price, ProductImage, Rating, WishlistButton } from './UI';

export const ProductCard = ({ product, order = 0 }) => {
  const reduce = useReducedMotion();
  const { setQuickViewId } = useStore();
  return (
    <motion.article
      className="product-card"
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(order * 0.025, 0.18), duration: 0.25 }}
    >
      <div className="product-media">
        <Link className="product-image" to={`/product/${product.id}`}>
          <ProductImage src={product.image} alt={product.name} />
          {product.badge && <span className="discount-chip">{product.badge}</span>}
          {product.stock <= 8 && product.stock > 0 && <span className="stock-chip">Only {product.stock} left</span>}
        </Link>
        <WishlistButton id={product.id} />
        <button
          type="button"
          className="quick-view-btn"
          aria-label={`Quick view ${product.name}`}
          onClick={() => setQuickViewId(product.id)}
        >
          <Eye size={16} />
        </button>
      </div>
      <div className="product-card__content">
        <Link to={`/category/${product.category}`} className="product-category">
          {product.category.replace('-', ' & ')}
        </Link>
        <Link to={`/product/${product.id}`} className="product-name">
          {product.name}
        </Link>
        <p className="product-unit">{product.brand} · {product.unit}</p>
        <div className="product-meta">
          <Price product={product} />
          <Rating value={product.rating} compact />
        </div>
        <AddButton product={product} />
      </div>
    </motion.article>
  );
};

export const ProductGrid = ({ products, className = '' }) => (
  <div className={`product-grid ${className}`}>
    {products.map((product, index) => (
      <ProductCard product={product} order={index} key={product.id} />
    ))}
  </div>
);

export const ProductSkeletons = ({ count = 4 }) => (
  <div className="product-grid">
    {Array.from({ length: count }, (_, i) => (
      <div className="product-skeleton" key={i}>
        <span />
        <i />
        <i />
        <i />
      </div>
    ))}
  </div>
);
