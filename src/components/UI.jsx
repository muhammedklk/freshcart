import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, Clock3, Heart, Leaf, Minus, Plus, Search, Star, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatINR } from '../utils/format';
import { useStore } from '../context/StoreContext';

export const Logo = ({ dark = false }) => <Link to="/" className={`brand ${dark ? 'brand--dark' : ''}`} aria-label="FreshCart home"><span className="brand-mark"><Leaf size={17} strokeWidth={2.8} /></span><span>FreshCart</span></Link>;

const FALLBACK_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="#ffffff"/><g fill="none" stroke="#2e6b43" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="0.45"><path d="M84 134c0-30 28-54 68-54 0 40-24 68-54 68-6 0-11-1-14-4Z"/><path d="M84 156c12-18 28-34 52-46"/></g></svg>',
)}`;

export const ProductImage = ({ src, alt = '', className = '', loading = 'lazy' }) => {
  const [imgSrc, setImgSrc] = useState(src || FALLBACK_IMAGE);

  useEffect(() => {
    setImgSrc(src || FALLBACK_IMAGE);
  }, [src]);

  return (
    <img
      src={imgSrc}
      alt={alt}
      className={className}
      loading={loading}
      decoding="async"
      onError={() => {
        if (imgSrc !== FALLBACK_IMAGE) setImgSrc(FALLBACK_IMAGE);
      }}
    />
  );
};

export const PageMotion = ({ children }) => {
  const reduce = useReducedMotion();
  return <motion.main initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? {} : { opacity: 0, y: -8 }} transition={{ duration: 0.32, ease: 'easeOut' }}>{children}</motion.main>;
};

export const SectionHead = ({ eyebrow, title, copy, action, className = '' }) => <div className={`section-head ${className}`}>
  <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2>{copy && <p>{copy}</p>}</div>{action && <div>{action}</div>}
</div>;

export const Rating = ({ value, reviews, compact = false }) => <span className={`rating ${compact ? 'rating--compact' : ''}`}><Star size={compact ? 13 : 15} fill="currentColor" /> <b>{value}</b>{reviews ? <small>({reviews})</small> : null}</span>;

export const Price = ({ product, size = '' }) => <div className={`price ${size}`}><strong>{formatINR(product.price)}</strong>{product.originalPrice && <del>{formatINR(product.originalPrice)}</del>}</div>;

export const QuantitySelector = ({ value, onChange, small = false }) => <div className={`quantity ${small ? 'quantity--small' : ''}`} aria-label="Quantity selector"><button type="button" onClick={() => onChange(Math.max(1, value - 1))} aria-label="Decrease quantity"><Minus size={15} /></button><span>{value}</span><button type="button" onClick={() => onChange(value + 1)} aria-label="Increase quantity"><Plus size={15} /></button></div>;

export const WishlistButton = ({ id, className = '' }) => {
  const { wishlist, toggleWishlist } = useStore();
  const active = wishlist.includes(id);
  return <motion.button type="button" whileTap={{ scale: 0.82 }} onClick={(event) => { event.preventDefault(); event.stopPropagation(); toggleWishlist(id); }} className={`wish-btn ${active ? 'is-active' : ''} ${className}`} aria-label={active ? 'Remove from wishlist' : 'Add to wishlist'}><Heart size={18} fill={active ? 'currentColor' : 'none'} /></motion.button>;
};

export const Breadcrumb = ({ items = [] }) => <nav className="breadcrumb-wrap" aria-label="Breadcrumb"><Link to="/">Home</Link>{items.map((item, i) => <span key={i}>{i !== items.length - 1 && item.to ? <Link to={item.to}>{item.label}</Link> : <em>{item.label}</em>}</span>)}</nav>;

export const AddButton = ({ product, full = false, label = 'Add' }) => {
  const { addToCart } = useStore();
  const disabled = product.stock <= 0;
  return <motion.button type="button" whileTap={{ scale: 0.96 }} disabled={disabled} onClick={(event) => { event.preventDefault(); event.stopPropagation(); addToCart(product.id); }} className={`btn-add ${full ? 'btn-add--full' : ''}`}><Plus size={16} />{disabled ? 'Out of stock' : label}</motion.button>;
};

export const EmptyState = ({ title, copy, actionLabel = 'Browse groceries', to = '/shop', onAction, icon: Icon = Leaf }) => <div className="empty-state"><span className="empty-icon"><Icon size={29} /></span><h3>{title}</h3><p>{copy}</p>{onAction ? <button type="button" className="btn-primary" onClick={onAction}>{actionLabel}<ChevronRight size={17} /></button> : <Link className="btn-primary" to={to}>{actionLabel}<ChevronRight size={17} /></Link>}</div>;

export const Toast = () => {
  const { toast } = useStore();
  return <motion.div aria-live="polite" className="toast-stack">{toast && <motion.div key={toast.id} initial={{ opacity: 0, y: 18, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }} className={`toast-note toast-note--${toast.type}`}><Check size={17}/>{toast.message}</motion.div>}</motion.div>;
};

export const BackLink = ({ to = '/shop', children = 'Back to shopping' }) => <Link to={to} className="back-link"><ChevronLeft size={17}/>{children}</Link>;

const HISTORY_KEY = 'freshcart_recent_searches';

const loadRecentSearches = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveRecentSearches = (items) => {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('freshcart:search-history'));
};

export const SearchInput = ({ initial = '', onSearch, big = false }) => {
  const { catalogProducts } = useStore();
  const [query, setQuery] = useState(initial);
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState(loadRecentSearches);
  const wrapRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    setQuery(initial);
  }, [initial]);

  useEffect(() => {
    const sync = () => setRecent(loadRecentSearches());
    window.addEventListener('freshcart:search-history', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('freshcart:search-history', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const trimmed = query.trim();

  const matchingRecent = useMemo(() => {
    if (!trimmed) return recent;
    const q = trimmed.toLowerCase();
    return recent.filter((item) => item.toLowerCase().includes(q));
  }, [recent, trimmed]);

  const matchingProducts = useMemo(() => {
    if (!trimmed) return [];
    const q = trimmed.toLowerCase();
    return catalogProducts
      .filter((p) => p.status === 'active' && `${p.name} ${p.brand} ${p.category} ${p.description || ''}`.toLowerCase().includes(q))
      .slice(0, 5);
  }, [catalogProducts, trimmed]);

  const runSearch = (term) => {
    const value = term.trim();
    if (value) {
      const next = [value, ...loadRecentSearches().filter((item) => item.toLowerCase() !== value.toLowerCase())].slice(0, 8);
      saveRecentSearches(next);
      setRecent(next);
    }
    setQuery(value);
    setOpen(false);
    if (onSearch) {
      onSearch(value);
    } else {
      navigate(value ? `/search?q=${encodeURIComponent(value)}` : '/shop');
    }
  };

  const removeHistoryItem = (event, term) => {
    event.preventDefault();
    event.stopPropagation();
    const next = recent.filter((item) => item !== term);
    saveRecentSearches(next);
    setRecent(next);
  };

  const clearHistory = (event) => {
    event.preventDefault();
    event.stopPropagation();
    saveRecentSearches([]);
    setRecent([]);
  };

  const submit = (event) => {
    event.preventDefault();
    runSearch(query);
  };

  const showDropdown = open && (matchingRecent.length > 0 || matchingProducts.length > 0);

  return (
    <div className={`search-wrap ${big ? 'search-wrap--big' : ''}`} ref={wrapRef}>
      <form onSubmit={submit} className={`search-input ${big ? 'search-input--big' : ''}`}>
        <Search size={18} />
        <input
          value={query}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          placeholder="Search for fresh groceries"
          aria-label="Search groceries"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              if (onSearch) onSearch('');
              setOpen(true);
            }}
          >
            <X size={15} />
          </button>
        )}
        <button type="submit">Search</button>
      </form>

      {showDropdown && (
        <div className="search-dropdown" role="listbox" aria-label="Search suggestions">
          {matchingRecent.length > 0 && (
            <div className="search-dropdown__section">
              <div className="search-dropdown__head">
                <span>Recent searches</span>
                <button type="button" onClick={clearHistory}>Clear</button>
              </div>
              {matchingRecent.map((term) => (
                <div key={term} className="search-dropdown__row">
                  <button
                    type="button"
                    className="search-dropdown__item"
                    onClick={() => runSearch(term)}
                  >
                    <Clock3 size={14} />
                    <span>{term}</span>
                  </button>
                  <button
                    type="button"
                    className="search-dropdown__remove"
                    aria-label={`Remove ${term}`}
                    onClick={(event) => removeHistoryItem(event, term)}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {matchingProducts.length > 0 && (
            <div className="search-dropdown__section">
              <div className="search-dropdown__head">
                <span>Products</span>
              </div>
              {matchingProducts.map((product) => (
                <Link
                  key={product.id}
                  to={`/product/${product.id}`}
                  className="search-dropdown__product"
                  onClick={() => {
                    if (trimmed) {
                      const next = [trimmed, ...loadRecentSearches().filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, 8);
                      saveRecentSearches(next);
                    }
                    setOpen(false);
                  }}
                >
                  <ProductImage src={product.image} alt="" />
                  <span>
                    <b>{product.name}</b>
                    <small>{product.brand} · {product.unit}</small>
                  </span>
                  <strong>{formatINR(product.price)}</strong>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
