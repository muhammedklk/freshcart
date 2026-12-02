import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, ChevronRight, Heart, Leaf, PackageCheck, ShieldCheck, ShoppingBag, Star, Truck, Zap } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatINR } from '../utils/format';
import { productService, reviewService } from '../services';
import { ProductGrid } from '../components/ProductCard';
import { Breadcrumb, EmptyState, PageMotion, ProductImage, QuantitySelector, Rating, SectionHead, WishlistButton } from '../components/UI';
import { useStore } from '../context/StoreContext';
import { usePageMeta } from '../hooks/usePageMeta';

export function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { catalogProducts, getProductById, addToCart, toggleWishlist, wishlist, recentlyViewed, trackRecentlyViewed, notify } = useStore();
  const contextProduct = getProductById(id);
  const [freshProduct, setFreshProduct] = useState(null);
  const [fetchingProduct, setFetchingProduct] = useState(false);
  const product = freshProduct && (freshProduct.id === id || freshProduct.slug === id || freshProduct._id === id) ? freshProduct : contextProduct;

  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [reviews, setReviews] = useState([]);
  const [reviewForm, setReviewForm] = useState({ author: '', rating: 5, comment: '' });
  const [reviewErr, setReviewErr] = useState('');

  usePageMeta(
    product ? `${product.name} (${product.brand})` : 'Product Details',
    product?.description || 'Explore fresh groceries on FreshCart.',
  );

  useEffect(() => {
    let active = true;
    setFreshProduct(null);
    setFetchingProduct(true);
    productService
      .getProductById(id)
      .then((data) => {
        if (active && data) setFreshProduct(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setFetchingProduct(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const productId = product?.id;
  const variantDefault = product?.variants?.find((v) => v.unit === product.unit) ||
    product?.variants?.[0] ||
    (product ? { unit: product.unit, price: product.price, originalPrice: product.originalPrice } : null);

  useEffect(() => {
    if (!productId) return undefined;
    let active = true;
    trackRecentlyViewed(productId);
    setQuantity(1);
    setActiveImageIdx(0);
    setSelectedVariant(variantDefault);
    setReviews(reviewService.listByProduct(productId));
    reviewService.fetchByProduct(productId).then((list) => {
      if (active && Array.isArray(list)) setReviews(list);
    }).catch(() => {});
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, trackRecentlyViewed]);

  if (!product && fetchingProduct) {
    return (
      <PageMotion>
        <div className="shell page-top">
          <div style={{ padding: '60px 0', textAlign: 'center', color: '#6c776b' }}>Loading product details…</div>
        </div>
      </PageMotion>
    );
  }

  if (!product) {
    return (
      <PageMotion>
        <div className="shell page-top">
          <EmptyState title="This item has left the shelf" copy="The fresh thing you’re looking for isn’t available here." actionLabel="Browse groceries" />
        </div>
      </PageMotion>
    );
  }

  const activeVariant = selectedVariant || { unit: product.unit, price: product.price, originalPrice: product.originalPrice };
  const discount = activeVariant.originalPrice ? Math.round((1 - activeVariant.price / activeVariant.originalPrice) * 100) : 0;
  const gallery = product.images?.length ? product.images : [product.image];
  const wished = wishlist.includes(product.id);
  const related = catalogProducts.filter((item) => item.category === product.category && item.id !== product.id).slice(0, 4);
  const recentOthers = recentlyViewed
    .filter((rid) => rid !== product.id)
    .map(getProductById)
    .filter(Boolean)
    .slice(0, 4);
  const totalReviewCount = Math.max(Number(product.reviewCount ?? product.reviews ?? 0), reviews.length);

  const submitReview = async (event) => {
    event.preventDefault();
    setReviewErr('');
    if (reviewForm.comment.trim().length < 3) {
      setReviewErr('Please write at least 3 characters for your review.');
      notify('Please write a short review before submitting.', 'neutral');
      return;
    }
    try {
      const updated = await reviewService.addReview(product.id, reviewForm);
      setReviews(updated);
      setReviewForm({ author: '', rating: 5, comment: '' });
      const refreshed = await productService.getProductById(product.id).catch(() => null);
      if (refreshed) setFreshProduct(refreshed);
      notify('Thank you — your review has been published.');
    } catch (err) {
      const msg = err?.message || 'Could not submit review.';
      setReviewErr(msg);
      notify(msg, 'neutral');
    }
  };

  return (
    <PageMotion>
      <div className="shell page-top">
        <Breadcrumb items={[{ label: product.category.replace('-', ' & '), to: `/category/${product.category}` }, { label: product.name }]} />

        <section className="product-detail">
          <div className="product-gallery">
            <div className="product-detail__image">
              <ProductImage src={gallery[activeImageIdx] || product.image} alt={product.name} loading="eager" />
              {discount > 0 && <span className="discount-chip">{discount}% off</span>}
              <WishlistButton id={product.id} />
              <span className="image-note"><Leaf size={15} />Freshly packed for you</span>
            </div>
            <div className="product-thumbs" aria-label="Product gallery">
              {gallery.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  className={`product-thumb ${activeImageIdx === idx ? 'is-active' : ''}`}
                  onClick={() => setActiveImageIdx(idx)}
                  aria-label={`View image ${idx + 1} of ${product.name}`}
                >
                  <ProductImage src={imgUrl} alt="" loading="eager" />
                </button>
              ))}
            </div>
          </div>

          <div className="product-detail__info">
            <Link to={`/category/${product.category}`} className="product-category">
              {product.brand} · {product.category.replace('-', ' & ')}
            </Link>
            <h1>{product.name}</h1>
            <div className="detail-rating">
              <Rating value={product.rating} reviews={totalReviewCount} />
              <span>•</span>
              <span className={product.stock <= 8 ? 'stock-low' : 'stock-ok'}>
                {product.availability} ({product.stock} units)
              </span>
            </div>
            <p className="detail-description">{product.description}</p>

            <div className="detail-price">
              <div className="price price--large">
                <strong>{formatINR(activeVariant.price)}</strong>
                {activeVariant.originalPrice && <del>{formatINR(activeVariant.originalPrice)}</del>}
              </div>
              {discount > 0 && <span>You save {discount}%</span>}
            </div>

            {product.variants?.length > 1 && (
              <div className="variant-block">
                <p>Select weight / pack</p>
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

            <div className="purchase-block">
              <p>Quantity</p>
              <div className="purchase-actions">
                <QuantitySelector value={quantity} onChange={setQuantity} />
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  className="btn-primary"
                  disabled={product.stock <= 0}
                  onClick={() => addToCart(product.id, quantity, true, activeVariant)}
                >
                  <ShoppingBag size={18} />
                  Add to basket · {formatINR(activeVariant.price * quantity)}
                </motion.button>
              </div>
              <div className="purchase-secondary">
                <button
                  type="button"
                  className="btn-dark"
                  disabled={product.stock <= 0}
                  onClick={() => {
                    addToCart(product.id, quantity, false, activeVariant);
                    navigate('/checkout');
                  }}
                >
                  <Zap size={16} />
                  Buy now
                </button>
                <button
                  type="button"
                  className={`btn-outline ${wished ? 'is-active' : ''}`}
                  onClick={() => toggleWishlist(product.id)}
                >
                  <Heart size={16} fill={wished ? 'currentColor' : 'none'} />
                  {wished ? 'Saved in wishlist' : 'Add to wishlist'}
                </button>
              </div>
            </div>

            <div className="detail-specs">
              <h3>Product specifications</h3>
              <dl>
                <div><dt>Brand</dt><dd>{product.brand}</dd></div>
                <div><dt>SKU</dt><dd>{product.sku}</dd></div>
                <div><dt>Selected Pack</dt><dd>{activeVariant.unit}</dd></div>
                <div><dt>Origin</dt><dd>{product.specs?.origin}</dd></div>
                <div><dt>Shelf Life</dt><dd>{product.specs?.shelfLife}</dd></div>
                <div><dt>Storage</dt><dd>{product.specs?.storage}</dd></div>
              </dl>
            </div>

            <div className="detail-promises">
              <div><Truck size={19} /><span><b>Fast local delivery</b><small>Delivered chilled, carefully packed.</small></span></div>
              <div><ShieldCheck size={19} /><span><b>Freshness promise</b><small>Not perfect? We’ll make it right.</small></span></div>
              <div><PackageCheck size={19} /><span><b>Easy returns</b><small>Get a no-fuss refund for quality issues.</small></span></div>
            </div>
          </div>
        </section>

        <section className="detail-info-grid">
          <div>
            <h3>Why you’ll love it</h3>
            <p>Every FreshCart pick is assessed for quality before it reaches your basket. This product is handled with care and packed only after your order is placed.</p>
          </div>
          <div>
            <h3>Good to know</h3>
            <ul>
              <li><CheckCircle2 size={16} />Stored and packed to preserve freshness</li>
              <li><CheckCircle2 size={16} />Quality checked before delivery</li>
              <li><CheckCircle2 size={16} />Best enjoyed within {product.specs?.shelfLife}</li>
            </ul>
          </div>
          <div>
            <h3>Delivery notes</h3>
            <p>Order before 7 pm for a next-day slot. Chilled items travel in temperature-conscious packaging where needed.</p>
          </div>
        </section>

        <section className="reviews-section">
          <SectionHead
            eyebrow="Customer notes"
            title="Reviews & ratings"
            copy={`${product.rating} out of 5 across ${totalReviewCount} neighbour reviews.`}
          />
          <div className="reviews-layout">
            <div className="reviews-list">
              {reviews.length === 0 ? (
                <div className="review-empty">No written reviews yet. Share your thoughts below!</div>
              ) : (
                reviews.map((rev) => (
                  <article className="review-card" key={rev.id}>
                    <div className="review-card__head">
                      <b>{rev.author}</b>
                      <span><Star size={13} fill="currentColor" /> {rev.rating}.0</span>
                    </div>
                    <p>{rev.comment}</p>
                    <small>{rev.date}</small>
                  </article>
                ))
              )}
            </div>
            <form className="review-form" onSubmit={submitReview}>
              <h3>Leave a review</h3>
              <label>
                <span>Your name</span>
                <input
                  value={reviewForm.author}
                  onChange={(e) => setReviewForm({ ...reviewForm, author: e.target.value })}
                  placeholder="Your name (optional)"
                />
              </label>
              <label>
                <span>Rating</span>
                <select
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                >
                  <option value={5}>5 — Excellent</option>
                  <option value={4}>4 — Very good</option>
                  <option value={3}>3 — Good</option>
                  <option value={2}>2 — Fair</option>
                  <option value={1}>1 — Poor</option>
                </select>
              </label>
              <label>
                <span>Your feedback</span>
                <textarea
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                  placeholder="How was the freshness and quality?"
                />
              </label>
              {reviewErr && <p className="auth-error">{reviewErr}</p>}
              <button type="submit" className="btn-primary">Submit review</button>
            </form>
          </div>
        </section>

        <section className="section-space">
          <div className="section-head">
            <div><p className="eyebrow">More from the shelf</p><h2>You may also like</h2></div>
            <Link className="text-button" to={`/category/${product.category}`}>See all <ChevronRight size={16} /></Link>
          </div>
          <ProductGrid products={related} />
        </section>

        {recentOthers.length > 0 && (
          <section className="section-pale bleed-section">
            <div className="shell section-space">
              <div className="section-head">
                <div><p className="eyebrow">Recently viewed</p><h2>Keep exploring</h2></div>
              </div>
              <ProductGrid products={recentOthers} />
            </div>
          </section>
        )}
      </div>
    </PageMotion>
  );
}
