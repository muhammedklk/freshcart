import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Heart, ShoppingBag, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatINR } from '../utils/format';
import { useStore } from '../context/StoreContext';
import { ProductImage, QuantitySelector, Rating } from './UI';

export function QuickViewModal() {
  const { quickViewId, setQuickViewId, addToCart, toggleWishlist, wishlist, getProductById } = useStore();
  const product = quickViewId ? getProductById(quickViewId) : null;
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const reduce = useReducedMotion();
  const navigate = useNavigate();

  useEffect(() => {
    if (!product) return;
    setQuantity(1);
    const defaultVariant = product.variants?.find((v) => v.unit === product.unit) || product.variants?.[0] || {
      unit: product.unit,
      price: product.price,
      originalPrice: product.originalPrice,
    };
    setSelectedVariant(defaultVariant);
  }, [product]);

  useEffect(() => {
    if (!quickViewId) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setQuickViewId(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [quickViewId, setQuickViewId]);

  const activeVariant = selectedVariant || (product ? { unit: product.unit, price: product.price, originalPrice: product.originalPrice } : null);
  const wished = product ? wishlist.includes(product.id) : false;

  return (
    <AnimatePresence>
      {product && activeVariant && (
        <motion.div
          className="qv-wrap"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qv-title"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <button type="button" className="drawer-scrim" aria-label="Close quick view" onClick={() => setQuickViewId(null)} />
          <motion.div
            className="qv-modal"
            initial={reduce ? false : { opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2 }}
          >
            <button type="button" className="qv-close" aria-label="Close quick view" onClick={() => setQuickViewId(null)}>
              <X size={18} />
            </button>
            <div className="qv-grid">
              <div className="qv-image">
                <ProductImage src={product.image} alt={product.name} loading="eager" />
                {product.badge && <span className="discount-chip">{product.badge}</span>}
              </div>
              <div className="qv-info">
                <p className="product-category">{product.brand} · {product.category.replace('-', ' & ')}</p>
                <h2 id="qv-title">{product.name}</h2>
                <div className="detail-rating">
                  <Rating value={product.rating} reviews={product.reviews} />
                  <span>•</span>
                  <span className={product.stock <= 8 ? 'stock-low' : 'stock-ok'}>{product.availability}</span>
                </div>
                <p className="qv-desc">{product.description}</p>
                <div className="detail-price">
                  <div className="price price--large">
                    <strong>{formatINR(activeVariant.price)}</strong>
                    {activeVariant.originalPrice && <del>{formatINR(activeVariant.originalPrice)}</del>}
                  </div>
                </div>

                {product.variants?.length > 1 && (
                  <div className="variant-block">
                    <p>Pack size</p>
                    <div className="variant-chips">
                      {product.variants.map((variant) => (
                        <button
                          key={variant.unit}
                          type="button"
                          className={`variant-chip ${activeVariant.unit === variant.unit ? 'is-selected' : ''}`}
                          onClick={() => setSelectedVariant(variant)}
                        >
                          <span>{variant.unit}</span>
                          <b>{formatINR(variant.price)}</b>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="qv-actions">
                  <QuantitySelector value={quantity} onChange={setQuantity} />
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={product.stock <= 0}
                    onClick={() => {
                      addToCart(product.id, quantity, true, activeVariant);
                      setQuickViewId(null);
                    }}
                  >
                    <ShoppingBag size={17} />
                    Add · {formatINR(activeVariant.price * quantity)}
                  </button>
                  <button
                    type="button"
                    className={`qv-wish ${wished ? 'is-active' : ''}`}
                    aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
                    onClick={() => toggleWishlist(product.id)}
                  >
                    <Heart size={18} fill={wished ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <div className="qv-footer">
                  <button
                    type="button"
                    className="btn-dark qv-buy"
                    disabled={product.stock <= 0}
                    onClick={() => {
                      addToCart(product.id, quantity, false, activeVariant);
                      setQuickViewId(null);
                      navigate('/checkout');
                    }}
                  >
                    <CheckCircle2 size={16} />
                    Buy now
                  </button>
                  <Link to={`/product/${product.id}`} className="text-button" onClick={() => setQuickViewId(null)}>
                    Full details <ArrowRight size={15} />
                  </Link>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

