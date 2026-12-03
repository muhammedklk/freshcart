import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { API_CONFIG } from '../config/api';
import { brands as defaultBrands, categories as defaultCategories, products as defaultProducts } from '../data/products';
import { banners as defaultBanners } from '../data/catalogMeta';
import {
  addressService,
  authService,
  calculateCartTotals,
  cartService,
  categoryService,
  deliveryService,
  hydrateCartItems,
  itemKey,
  orderService,
  productService,
  readStorage,
  userService,
  wishlistService,
  writeStorage,
} from '../services';
import { DEFAULT_STORE_CONFIG } from '../services/deliveryService';
import { getAccessToken } from '../services/apiClient';

const StoreContext = createContext(null);
const RECENT_KEY = 'freshcart-recently-viewed';
const COUPON_KEY = 'freshcart-coupon';

export function StoreProvider({ children }) {
  const [catalogProducts, setCatalogProducts] = useState(() => (API_CONFIG.useMock ? defaultProducts : []));
  const [catalogCategories, setCatalogCategories] = useState(() => (API_CONFIG.useMock ? defaultCategories : []));
  const [catalogBrands, setCatalogBrands] = useState(() => (API_CONFIG.useMock ? defaultBrands : []));
  const [catalogBanners, setCatalogBanners] = useState(() => (API_CONFIG.useMock ? defaultBanners : []));
  const [storeConfig, setStoreConfig] = useState(DEFAULT_STORE_CONFIG);
  const [catalogLoading, setCatalogLoading] = useState(() => !API_CONFIG.useMock);
  const [catalogError, setCatalogError] = useState('');

  const [cart, setCart] = useState(() => cartService.getCart());
  const [wishlist, setWishlist] = useState(() => wishlistService.getWishlist());
  const [orders, setOrders] = useState(() => (API_CONFIG.useMock ? orderService.listOrders() : []));
  const [recentlyViewed, setRecentlyViewed] = useState(() => readStorage(RECENT_KEY, []));
  const [couponCode, setCouponCode] = useState(() => readStorage(COUPON_KEY, ''));
  const [appliedCouponInfo, setAppliedCouponInfo] = useState(null);

  const [user, setUser] = useState(() => authService.getSession());
  const [profile, setProfile] = useState(() => userService.getProfile());
  const [addresses, setAddresses] = useState(() => (API_CONFIG.useMock ? addressService.listAddresses() : []));
  const [toast, setToast] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickViewId, setQuickViewId] = useState(null);

  const toastTimer = useRef(null);
  const lastCatalogFetchAt = useRef(0);
  const cartRef = useRef(cart);
  const wishlistRef = useRef(wishlist);
  cartRef.current = cart;
  wishlistRef.current = wishlist;

  const notify = useCallback((message, type = 'success') => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ message, type, id: Date.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const refreshCatalog = useCallback(async ({ force = false } = {}) => {
    if (API_CONFIG.useMock) return;
    const now = Date.now();
    if (!force && now - lastCatalogFetchAt.current < 8000) return;
    lastCatalogFetchAt.current = now;
    setCatalogLoading(true);
    let nextCatalogError = '';
    try {
      const [prods, cats, brs, bnrs, cfg] = await Promise.all([
        productService.listProducts({ limit: API_CONFIG.catalogLimit }).catch((err) => {
          nextCatalogError = err?.message || 'Unable to load products from the backend API.';
          return null;
        }),
        categoryService.listCategories().catch(() => null),
        productService.listBrands().catch(() => null),
        productService.listBanners().catch(() => null),
        deliveryService.fetchConfig().catch(() => null),
      ]);
      if (Array.isArray(prods)) {
        setCatalogProducts(prods);
        setCatalogError('');
      } else {
        setCatalogError(nextCatalogError || 'Unable to load products from the backend API.');
      }
      if (Array.isArray(cats)) setCatalogCategories(cats);
      if (Array.isArray(brs)) setCatalogBrands(brs);
      if (Array.isArray(bnrs)) setCatalogBanners(bnrs);
      if (cfg) setStoreConfig(cfg);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const getProductById = useCallback(
    (idOrSlug) => {
      if (!idOrSlug) return null;
      const found = catalogProducts.find((p) => p.id === idOrSlug || p.slug === idOrSlug || p._id === idOrSlug);
      if (found) return found;
      return API_CONFIG.useMock ? defaultProducts.find((p) => p.id === idOrSlug || p.slug === idOrSlug) || null : null;
    },
    [catalogProducts],
  );

  const hydrateFromBackend = useCallback(async () => {
    if (API_CONFIG.useMock) return;
    try {
      const me = await authService.fetchMe();
      if (!me) {
        setUser(null);
        return;
      }
      setUser(me);
      const [serverCartRes, serverWishlist, serverOrders, serverProfile, serverAddresses] = await Promise.all([
        cartService.fetchCart().catch(() => null),
        wishlistService.fetchWishlist().catch(() => null),
        orderService.fetchOrders().catch(() => null),
        userService.fetchProfile().catch(() => null),
        addressService.fetchAddresses().catch(() => null),
      ]);

      const localCart = cartRef.current || [];
      const serverItems = Array.isArray(serverCartRes) ? serverCartRes : serverCartRes?.items || [];
      if (serverItems.length > 0) {
        // Merge any unique guest cart items not already in server cart
        const mergedMap = new Map(serverItems.map((i) => [i.key || itemKey(i.id, i.unit), i]));
        let addedGuest = false;
        for (const g of localCart) {
          const k = g.key || itemKey(g.id, g.unit);
          if (!mergedMap.has(k)) {
            mergedMap.set(k, g);
            addedGuest = true;
          }
        }
        const merged = Array.from(mergedMap.values());
        setCart(merged);
        if (addedGuest) cartService.saveCart(merged, couponCode).catch(() => {});
        else if (serverCartRes?.couponCode) setCouponCode(serverCartRes.couponCode);
      } else if (localCart.length > 0) {
        cartService.saveCart(localCart, couponCode).catch(() => {});
      }

      const localWish = wishlistRef.current || [];
      if (Array.isArray(serverWishlist)) {
        const mergedWish = Array.from(new Set([...serverWishlist, ...localWish]));
        setWishlist(mergedWish);
        if (mergedWish.length > serverWishlist.length) {
          wishlistService.saveWishlist(mergedWish).catch(() => {});
        }
      }

      if (Array.isArray(serverOrders)) setOrders(serverOrders);
      if (serverProfile) setProfile(serverProfile);
      if (Array.isArray(serverAddresses)) setAddresses(serverAddresses);
    } catch {
      // Preserve clean fallback state if backend refresh fails
    }
  }, [couponCode]);

  useEffect(() => {
    if (API_CONFIG.useMock) return undefined;
    refreshCatalog({ force: true });
    if (getAccessToken() || authService.hasSessionHint()) {
      hydrateFromBackend();
    }
    const onFocus = () => refreshCatalog();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshCatalog, hydrateFromBackend]);

  useEffect(() => {
    cartService.saveCart(cart, couponCode).catch(() => {});
  }, [cart, couponCode]);

  useEffect(() => {
    wishlistService.saveWishlist(wishlist).catch(() => {});
  }, [wishlist]);

  useEffect(() => { writeStorage(RECENT_KEY, recentlyViewed); }, [recentlyViewed]);
  useEffect(() => { writeStorage(COUPON_KEY, couponCode); }, [couponCode]);

  const cartItems = useMemo(() => hydrateCartItems(cart, getProductById), [cart, getProductById]);

  const rawSubtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + (item.price ?? item.product.price) * item.quantity, 0),
    [cartItems],
  );

  // Re-validate active coupon dynamically against backend whenever subtotal/coupon changes
  useEffect(() => {
    if (API_CONFIG.useMock) return undefined;
    if (!couponCode) {
      setAppliedCouponInfo(null);
      return undefined;
    }
    let active = true;
    productService
      .validateCoupon(couponCode, rawSubtotal)
      .then((res) => {
        if (!active) return;
        if (res?.valid && res?.coupon) {
          setAppliedCouponInfo(res.coupon);
        } else {
          setAppliedCouponInfo(null);
          if (res?.message && rawSubtotal > 0) {
            setCouponCode('');
            notify(res.message, 'neutral');
          }
        }
      })
      .catch(() => {
        if (active) setAppliedCouponInfo(null);
      });
    return () => {
      active = false;
    };
  }, [couponCode, rawSubtotal, notify]);

  const cartTotals = useMemo(
    () => calculateCartTotals(cartItems, couponCode, { appliedCouponInfo, storeConfig }),
    [cartItems, couponCode, appliedCouponInfo, storeConfig],
  );

  const addToCart = useCallback(
    (id, amount = 1, openDrawer = false, variant = null) => {
      const product = getProductById(id);
      if (!product || product.stock <= 0) {
        notify('This item is currently out of stock.', 'neutral');
        return;
      }
      const unit = variant?.unit || product.unit;
      const price = variant?.price ?? product.price;
      const key = itemKey(product.id, unit);

      const existing = cartRef.current.find((item) => (item.key || itemKey(item.id, item.unit || product.unit)) === key);
      const nextQty = (existing?.quantity || 0) + amount;
      if (nextQty > product.stock) {
        notify(`Only ${product.stock} unit(s) available for ${product.name}.`, 'neutral');
        return;
      }

      setCart((current) => {
        const hit = current.find((item) => (item.key || itemKey(item.id, item.unit || product.unit)) === key);
        if (hit) {
          return current.map((item) =>
            (item.key || itemKey(item.id, item.unit || product.unit)) === key
              ? { ...item, key, unit, price, quantity: Math.min(product.stock, item.quantity + amount) }
              : item,
          );
        }
        return [...current, { id: product.id, key, unit, price, quantity: Math.min(product.stock, amount) }];
      });
      notify(`${product.name} (${unit}) added to your basket`);
      if (openDrawer) setDrawerOpen(true);
    },
    [getProductById, notify],
  );

  const updateQuantity = useCallback(
    (targetKey, quantity) => {
      const targetItem = cartRef.current.find(
        (item) => (item.key || itemKey(item.id, item.unit || getProductById(item.id)?.unit)) === targetKey || item.id === targetKey,
      );
      const product = targetItem ? getProductById(targetItem.id) : null;
      if (product && quantity > product.stock) {
        notify(`Maximum ${product.stock} unit(s) available in stock.`, 'neutral');
        return;
      }
      setCart((current) =>
        quantity <= 0
          ? current.filter((item) => (item.key || itemKey(item.id, item.unit || getProductById(item.id)?.unit)) !== targetKey && item.id !== targetKey)
          : current.map((item) =>
              (item.key || itemKey(item.id, item.unit || getProductById(item.id)?.unit)) === targetKey || item.id === targetKey
                ? { ...item, quantity }
                : item,
            ),
      );
    },
    [getProductById, notify],
  );

  const removeFromCart = useCallback(
    (targetKey) => {
      setCart((current) =>
        current.filter((item) => (item.key || itemKey(item.id, item.unit || getProductById(item.id)?.unit)) !== targetKey && item.id !== targetKey),
      );
      notify('Removed from your basket', 'neutral');
    },
    [getProductById, notify],
  );

  const clearCart = useCallback(() => {
    setCart([]);
    setCouponCode('');
    setAppliedCouponInfo(null);
    notify('Basket cleared', 'neutral');
  }, [notify]);

  const toggleWishlist = useCallback(
    (id) => {
      setWishlist((current) => {
        const hasItem = current.includes(id);
        notify(hasItem ? 'Removed from your favourites' : 'Saved to your favourites', hasItem ? 'neutral' : 'success');
        return hasItem ? current.filter((item) => item !== id) : [...current, id];
      });
    },
    [notify],
  );

  const moveToCart = useCallback(
    (id) => {
      const product = getProductById(id);
      if (!product || product.stock <= 0) {
        notify('This item is currently out of stock.', 'neutral');
        return;
      }
      addToCart(id, 1, false);
      setWishlist((current) => current.filter((item) => item !== id));
    },
    [addToCart, getProductById, notify],
  );

  const clearWishlist = useCallback(() => {
    setWishlist([]);
    notify('Wishlist cleared', 'neutral');
  }, [notify]);

  const trackRecentlyViewed = useCallback((id) => {
    if (!id) return;
    setRecentlyViewed((current) => [id, ...current.filter((item) => item !== id)].slice(0, 8));
  }, []);

  const applyCoupon = useCallback(
    async (code) => {
      const result = await productService.validateCoupon(code, cartTotals.subtotal);
      if (result.valid && result.coupon) {
        setCouponCode(result.coupon.code);
        setAppliedCouponInfo(result.coupon);
        notify(result.message);
      } else {
        notify(result?.message || 'Invalid coupon code.', 'neutral');
      }
      return result;
    },
    [cartTotals.subtotal, notify],
  );

  const removeCoupon = useCallback(() => {
    setCouponCode('');
    setAppliedCouponInfo(null);
    notify('Promo code removed', 'neutral');
  }, [notify]);

  const refreshOrders = useCallback(async () => {
    const list = await orderService.fetchOrders();
    if (Array.isArray(list)) setOrders(list);
    return list;
  }, []);

  const createOrder = useCallback(
    async (details) => {
      const order = await orderService.createOrder({ items: cart, couponCode, ...details });
      setOrders(orderService.listOrders());
      setCart([]);
      setCouponCode('');
      setAppliedCouponInfo(null);
      if (!API_CONFIG.useMock) {
        refreshCatalog({ force: true }).catch(() => {});
      }
      return order;
    },
    [cart, couponCode, refreshCatalog],
  );

  const cancelOrder = useCallback(
    async (orderId, reason) => {
      const updated = await orderService.cancelOrder(orderId, reason);
      setOrders(orderService.listOrders());
      if (!API_CONFIG.useMock) {
        refreshCatalog({ force: true }).catch(() => {});
      }
      notify('Order cancelled and stock restored', 'neutral');
      return updated;
    },
    [notify, refreshCatalog],
  );

  const requestReturn = useCallback(
    async (orderId, payload) => {
      const updated = await orderService.requestReturn(orderId, payload);
      setOrders(orderService.listOrders());
      notify('Return request submitted');
      return updated;
    },
    [notify],
  );

  const login = useCallback(
    async (credentials) => {
      const session = await authService.login(credentials);
      setUser(session);
      const nextProfile = { name: session.name || '', email: session.email || '', phone: session.phone || '' };
      setProfile(nextProfile);
      writeStorage('freshcart-profile', nextProfile);
      if (!API_CONFIG.useMock) {
        await hydrateFromBackend();
      }
      notify(`Signed in as ${session.name}`);
      return session;
    },
    [hydrateFromBackend, notify],
  );

  const register = useCallback(
    async (payload) => {
      const session = await authService.register(payload);
      setUser(session);
      const nextProfile = { name: session.name, email: session.email, phone: session.phone || '' };
      setProfile(nextProfile);
      writeStorage('freshcart-profile', nextProfile);
      if (!API_CONFIG.useMock) {
        await hydrateFromBackend();
      }
      notify(`Welcome to FreshCart, ${session.name}`);
      return session;
    },
    [hydrateFromBackend, notify],
  );

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    if (!API_CONFIG.useMock) {
      setOrders([]);
      setAddresses([]);
      setCart([]);
      setWishlist([]);
      setCouponCode('');
      setAppliedCouponInfo(null);
      const guestProfile = { name: 'FreshCart neighbour', phone: '', email: '' };
      setProfile(guestProfile);
      writeStorage('freshcart-cart', []);
      writeStorage('freshcart-wishlist', []);
      writeStorage('freshcart-orders', []);
      writeStorage('freshcart-addresses', []);
      writeStorage('freshcart-profile', guestProfile);
    }
    notify(API_CONFIG.useMock ? 'Signed out of demo account' : 'Signed out safely', 'neutral');
  }, [notify]);

  const saveProfile = useCallback(
    async (nextProfile) => {
      const saved = await userService.updateProfile(nextProfile);
      const normalized = { name: saved?.name || nextProfile.name, email: saved?.email || nextProfile.email, phone: saved?.phone || nextProfile.phone || '' };
      setProfile(normalized);
      setUser((prev) => (prev ? { ...prev, ...normalized } : prev));
      notify('Profile updated');
      return normalized;
    },
    [notify],
  );

  const saveAddress = useCallback(
    async (address) => {
      const next = await addressService.saveAddress(address);
      setAddresses(next);
      notify('Delivery address saved');
      return next;
    },
    [notify],
  );

  const deleteAddress = useCallback(
    async (id) => {
      const next = await addressService.deleteAddress(id);
      setAddresses(next);
      notify('Address removed', 'neutral');
      return next;
    },
    [notify],
  );

  const setDefaultAddress = useCallback(
    async (id) => {
      const next = await addressService.setDefaultAddress(id);
      setAddresses(next);
      notify('Default address updated');
      return next;
    },
    [notify],
  );

  const values = useMemo(
    () => ({
      catalogProducts,
      catalogCategories,
      catalogBrands,
      catalogBanners,
      storeConfig,
      catalogLoading,
      catalogError,
      refreshCatalog,
      getProductById,
      cart,
      cartItems,
      cartCount: cart.reduce((sum, item) => sum + item.quantity, 0),
      cartTotals,
      couponCode,
      applyCoupon,
      removeCoupon,
      wishlist,
      wishlistCount: wishlist.length,
      orders,
      refreshOrders,
      cancelOrder,
      requestReturn,
      recentlyViewed,
      trackRecentlyViewed,
      toast,
      notify,
      drawerOpen,
      setDrawerOpen,
      quickViewId,
      setQuickViewId,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      toggleWishlist,
      moveToCart,
      clearWishlist,
      createOrder,
      user,
      login,
      register,
      logout,
      profile,
      saveProfile,
      addresses,
      saveAddress,
      deleteAddress,
      setDefaultAddress,
    }),
    [
      catalogProducts, catalogCategories, catalogBrands, catalogBanners, storeConfig, catalogLoading, catalogError, refreshCatalog, getProductById,
      cart, cartItems, cartTotals, couponCode, applyCoupon, removeCoupon,
      wishlist, orders, refreshOrders, cancelOrder, requestReturn, recentlyViewed, trackRecentlyViewed,
      toast, notify, drawerOpen, quickViewId,
      addToCart, updateQuantity, removeFromCart, clearCart,
      toggleWishlist, moveToCart, clearWishlist, createOrder,
      user, login, register, logout, profile, saveProfile,
      addresses, saveAddress, deleteAddress, setDefaultAddress,
    ],
  );

  return <StoreContext.Provider value={values}>{children}</StoreContext.Provider>;
}

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore must be used within StoreProvider');
  return context;
};
