import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, Heart, MapPin, Menu, PackageCheck, ShoppingBag, Trash2, UserRound, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { formatINR } from '../utils/format';
import { useStore } from '../context/StoreContext';
import { Logo, ProductImage, QuantitySelector, SearchInput, Toast } from '../components/UI';
import { QuickViewModal } from '../components/QuickViewModal';
import { useScrollTop } from '../hooks/useScrollTop';

const nav = [
  { label: 'Shop', to: '/shop' },
  { label: 'Fresh deals', to: '/shop?sort=discount' },
  { label: 'Categories', to: '/categories' },
  { label: 'About us', to: '/about' },
];
const deliveryLocations = ['Bengaluru 560001', 'Kochi 682001', 'Mumbai 400001', 'Chennai 600001', 'Hyderabad 500001', 'Delhi 110001'];

export function SiteLayout() {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const location = useLocation();
  useScrollTop();

  React.useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  return (
    <>
      <Announcement />
      <Header menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />
      <MobileMenu open={menuOpen} close={() => setMenuOpen(false)} />
      <CartDrawer />
      <QuickViewModal />
      <React.Suspense fallback={<div style={{ minHeight: '55vh', display: 'grid', placeItems: 'center', color: '#2e6b43', fontWeight: 700 }}>Loading…</div>}>
        <Outlet />
      </React.Suspense>
      <Footer />
      <Toast />
    </>
  );
}

const Announcement = () => {
  const { storeConfig } = useStore();
  return (
    <div className="announcement">
      <div className="shell">
        <span>
          {storeConfig?.maintenanceMode
            ? 'Store maintenance active — checkout temporarily paused'
            : `Free delivery on orders over ${formatINR(storeConfig?.freeDeliveryThreshold ?? 799)}`}
        </span>
        <span className="announcement__right">
          Freshly packed today <i /> Delivery in {storeConfig?.expressEtaMinutes ?? 45} min
        </span>
      </div>
    </div>
  );
};

function Header({ menuOpen, onOpenMenu }) {
  const { cartCount, wishlistCount, user, setDrawerOpen, catalogCategories, storeConfig } = useStore();
  const [categoriesOpen, setCategoriesOpen] = React.useState(false);
  const [locationOpen, setLocationOpen] = React.useState(false);
  const [deliveryLocation, setDeliveryLocation] = React.useState(() => {
    try {
      return localStorage.getItem('freshcart_location') || 'Bengaluru 560001';
    } catch {
      return 'Bengaluru 560001';
    }
  });
  const [customLocation, setCustomLocation] = React.useState('');
  const categoryRef = React.useRef(null);
  const locationRef = React.useRef(null);

  React.useEffect(() => {
    if (!categoriesOpen && !locationOpen) return undefined;
    const onPointerDown = (event) => {
      if (categoryRef.current && !categoryRef.current.contains(event.target)) {
        setCategoriesOpen(false);
      }
      if (locationRef.current && !locationRef.current.contains(event.target)) {
        setLocationOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setCategoriesOpen(false);
        setLocationOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [categoriesOpen, locationOpen]);

  const selectLocation = (nextLocation) => {
    const trimmed = nextLocation.trim();
    if (!trimmed) return;
    setDeliveryLocation(trimmed);
    try {
      localStorage.setItem('freshcart_location', trimmed);
    } catch {
      // Ignore storage errors
    }
    setCustomLocation('');
    setLocationOpen(false);
  };

  return (
    <header className="site-header">
      <div className="shell header-main">
        <Logo />
        <div className="location-dropdown" ref={locationRef}>
          <button
            type="button"
            className={`header-location ${locationOpen ? 'is-open' : ''}`}
            aria-expanded={locationOpen}
            aria-haspopup="true"
            onClick={() => setLocationOpen((open) => !open)}
          >
            <MapPin size={17} />
            <span>
              <small>Deliver to</small>
              <b>{deliveryLocation}</b>
            </span>
            <ChevronDown size={15} className="header-location__chevron" />
          </button>
          {locationOpen && (
            <div className="location-menu" role="dialog" aria-label="Choose delivery location">
              <p className="location-menu__title">Choose delivery location</p>
              <form
                className="location-menu__form"
                onSubmit={(event) => {
                  event.preventDefault();
                  selectLocation(customLocation);
                }}
              >
                <input
                  value={customLocation}
                  onChange={(event) => setCustomLocation(event.target.value)}
                  placeholder="Enter city or PIN code"
                  aria-label="Enter city or PIN code"
                />
                <button type="submit">Apply</button>
              </form>
              <div className="location-menu__list">
                {deliveryLocations.map((city) => (
                  <button
                    key={city}
                    type="button"
                    className={`location-menu__item ${deliveryLocation === city ? 'is-selected' : ''}`}
                    onClick={() => selectLocation(city)}
                  >
                    <MapPin size={14} />
                    <span>{city}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="desktop-search">
          <SearchInput />
        </div>
        <div className="header-actions">
          <Link to="/wishlist" aria-label={`Wishlist (${wishlistCount} items)`} className="header-icon">
            <Heart size={20} />
            {wishlistCount > 0 && <span className="cart-count">{wishlistCount}</span>}
          </Link>
          <Link to={user ? '/account' : '/login'} aria-label={user ? 'My account' : 'Sign in'} className="header-icon">
            <UserRound size={20} />
            {user && <span className="auth-dot" aria-hidden="true" />}
          </Link>
          <button type="button" className="cart-button" onClick={() => setDrawerOpen(true)} aria-label={`Open basket (${cartCount} items)`}>
            <ShoppingBag size={19} />
            <span className="cart-count">{cartCount}</span>
          </button>
          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={onOpenMenu}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
          >
            <Menu size={23} />
          </button>
        </div>
      </div>
      <div className="shell mobile-search">
        <SearchInput />
      </div>
      <div className="nav-row">
        <div className="shell nav-inner">
          <div className="category-dropdown" ref={categoryRef}>
            <button
              type="button"
              className={`category-trigger ${categoriesOpen ? 'is-open' : ''}`}
              aria-expanded={categoriesOpen}
              aria-haspopup="true"
              onClick={() => setCategoriesOpen((open) => !open)}
            >
              <Menu size={17} />
              Shop categories
              <ChevronDown size={15} className="category-trigger__chevron" />
            </button>
            {categoriesOpen && (
              <div className="category-menu" role="menu">
                <div className="category-menu__list">
                  {catalogCategories.map((category) => (
                    <Link
                      key={category.id}
                      to={`/category/${category.id}`}
                      className="category-menu__item"
                      role="menuitem"
                      onClick={() => setCategoriesOpen(false)}
                    >
                      <ProductImage src={category.image} alt="" />
                      <span>
                        <b>{category.name}</b>
                        <small>{category.description}</small>
                      </span>
                    </Link>
                  ))}
                </div>
                <Link to="/categories" className="category-menu__all" onClick={() => setCategoriesOpen(false)}>
                  All categories & groceries
                </Link>
              </div>
            )}
          </div>
          <nav aria-label="Primary navigation">
            {nav.map((item) => (
              <NavLink key={item.label} to={item.to}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <span className="delivery-status">
            <PackageCheck size={18} />
            Delivery in <b>{storeConfig?.expressEtaMinutes ?? 45} min</b>
          </span>
        </div>
      </div>
    </header>
  );
}

function MobileMenu({ open, close }) {
  const { cartCount, wishlistCount, user, setDrawerOpen } = useStore();
  const reduce = useReducedMotion();

  React.useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="mobile-menu" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Close menu" className="menu-scrim" onClick={close} />
          <motion.div
            id="mobile-nav-drawer"
            className="mobile-menu__panel"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            initial={reduce ? false : { x: 320 }}
            animate={{ x: 0 }}
            exit={{ x: 320 }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
          >
            <div className="mobile-menu__head">
              <div onClick={close}>
                <Logo />
              </div>
              <button type="button" onClick={close} aria-label="Close menu">
                <X />
              </button>
            </div>
            <div className="mobile-menu__links">
              {nav.map((item) => (
                <NavLink onClick={close} key={item.label} to={item.to}>
                  {item.label}
                </NavLink>
              ))}
              <NavLink onClick={close} to="/wishlist" className="mobile-menu__badge-link">
                <span>My wishlist</span>
                {wishlistCount > 0 && <em>{wishlistCount}</em>}
              </NavLink>
              <NavLink onClick={close} to="/orders">My orders</NavLink>
              <NavLink onClick={close} to={user ? '/account' : '/login'}>
                {user ? 'My account' : 'Sign in / Register'}
              </NavLink>
              <NavLink onClick={close} to="/contact">Contact & support</NavLink>
            </div>
            <button
              type="button"
              className="mobile-cart"
              onClick={() => {
                close();
                setDrawerOpen(true);
              }}
            >
              <ShoppingBag />
              Your basket <span>{cartCount}</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function CartDrawer() {
  const { drawerOpen, setDrawerOpen, cartItems, cartTotals, storeConfig, updateQuantity, removeFromCart } = useStore();
  const reduce = useReducedMotion();

  React.useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, setDrawerOpen]);

  return (
    <AnimatePresence>
      {drawerOpen && (
        <motion.div className="drawer-wrap" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" className="drawer-scrim" onClick={() => setDrawerOpen(false)} aria-label="Close cart" />
          <motion.aside
            className="cart-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Shopping basket"
            initial={reduce ? false : { x: 460 }}
            animate={{ x: 0 }}
            exit={{ x: 460 }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
          >
            <div className="cart-drawer__head">
              <div>
                <p className="eyebrow">Your fresh picks</p>
                <h3>Your basket</h3>
              </div>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close cart">
                <X />
              </button>
            </div>
            {cartItems.length === 0 ? (
              <div className="drawer-empty">
                <ShoppingBag size={28} />
                <h4>Your basket is waiting</h4>
                <p>Add a few fresh things you love.</p>
                <Link onClick={() => setDrawerOpen(false)} to="/shop" className="btn-primary">
                  Browse the shop
                </Link>
              </div>
            ) : (
              <>
                <div className="drawer-items">
                  {cartItems.map(({ key, product, quantity, unit, price }) => (
                    <div className="drawer-item" key={key}>
                      <ProductImage src={product.image} alt={product.name} />
                      <div>
                        <Link onClick={() => setDrawerOpen(false)} to={`/product/${product.id}`}>
                          {product.name}
                        </Link>
                        <p>{unit}</p>
                        <b>{formatINR(price)}</b>
                      </div>
                      <div className="drawer-item__actions">
                        <button type="button" onClick={() => removeFromCart(key)} aria-label={`Remove ${product.name}`}>
                          <Trash2 size={16} />
                        </button>
                        <QuantitySelector small value={quantity} onChange={(value) => updateQuantity(key, value)} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="drawer-total">
                  <span>Subtotal</span>
                  <strong>{formatINR(cartTotals.subtotal)}</strong>
                </div>
                <Link onClick={() => setDrawerOpen(false)} to="/cart" className="btn-primary btn-primary--block">
                  Review basket
                </Link>
                <p className="drawer-note">
                  {cartTotals.subtotal >= (storeConfig?.freeDeliveryThreshold ?? 799)
                    ? 'You unlocked free delivery!'
                    : `Add ${formatINR((storeConfig?.freeDeliveryThreshold ?? 799) - cartTotals.subtotal)} more for free delivery.`}
                </p>
              </>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Footer() {
  const { catalogCategories, storeConfig } = useStore();
  const [email, setEmail] = React.useState('');
  const [message, setMessage] = React.useState('');
  const subscribe = (event) => {
    event.preventDefault();
    setMessage(
      /^\S+@\S+\.\S+$/.test(email)
        ? 'You’re on the list — welcome to FreshCart.'
        : 'Please enter a valid email address.',
    );
    if (/^\S+@\S+\.\S+$/.test(email)) setEmail('');
  };
  return (
    <footer className="footer">
      <div className="shell newsletter">
        <div>
          <p className="eyebrow">A little freshness, now and then</p>
          <h2>Good things belong in your inbox.</h2>
          <p>Seasonal drops, simple recipes, and member-only offers.</p>
        </div>
        <form onSubmit={subscribe}>
          <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Your email address" aria-label="Email address" />
          <button type="submit">Join us</button>
          {message && <small>{message}</small>}
        </form>
      </div>
      <div className="shell footer-grid">
        <div>
          <Logo dark />
          <p className="footer-intro">Thoughtfully sourced groceries, packed with care and delivered right to your door.</p>
        </div>
        <div>
          <h5>Shop</h5>
          <Link to="/shop">All groceries</Link>
          <Link to="/categories">All categories</Link>
          {catalogCategories.slice(0, 4).map((category) => (
            <Link key={category.id} to={`/category/${category.id}`}>
              {category.name}
            </Link>
          ))}
        </div>
        <div>
          <h5>FreshCart</h5>
          <Link to="/about">Our story</Link>
          <Link to="/contact">Contact & support</Link>
          <Link to="/faq">FAQs</Link>
          <Link to="/account">My account</Link>
          <Link to="/login">Sign in</Link>
        </div>
        <div>
          <h5>Policies & Help</h5>
          <Link to="/orders">Order history</Link>
          <Link to="/shipping-policy">Shipping policy</Link>
          <Link to="/return-refund-policy">Return & refund policy</Link>
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/terms">Terms & conditions</Link>
          <a href={`mailto:${storeConfig?.supportEmail || 'hello@freshcart.demo'}`}>{storeConfig?.supportEmail || 'hello@freshcart.demo'}</a>
        </div>
      </div>
      <div className="shell footer-bottom">
        <span>
          © 2026 FreshCart. All rights reserved. · Designed by{' '}
          <a
            href="https://muhammedfolio.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-credit-link"
          >
            kmuhammed
          </a>
        </span>
        <div className="footer-bottom__links">
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/terms">Terms of Service</Link>
        </div>
      </div>
    </footer>
  );
}
