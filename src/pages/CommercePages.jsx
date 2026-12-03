import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Clock3,
  CreditCard,
  Heart,
  MapPin,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  WalletCards,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { API_CONFIG } from '../config/api';
import { formatINR } from '../utils/format';
import { calculateCartTotals, deliveryService, orderService } from '../services';
import { useStore } from '../context/StoreContext';
import { Breadcrumb, EmptyState, PageMotion, ProductImage, QuantitySelector } from '../components/UI';
import { usePageMeta } from '../hooks/usePageMeta';

export const totalsFor = (items, couponCode = '', opts = {}) => calculateCartTotals(items, couponCode, opts);

export function OrderSummary({ items, compact = false, showCoupon = false }) {
  const { couponCode, applyCoupon, removeCoupon, cartTotals, storeConfig } = useStore();
  const [promoInput, setPromoInput] = useState(couponCode || '');
  const [promoNote, setPromoNote] = useState('');
  const {
    subtotal,
    itemSavings,
    delivery,
    autoDiscount,
    couponDiscount,
    appliedCoupon,
    taxRate,
    taxAmount,
    total,
    freeDeliveryThreshold,
  } = cartTotals;

  useEffect(() => {
    setPromoInput(couponCode || '');
  }, [couponCode]);

  const submitPromo = async (event) => {
    event.preventDefault();
    try {
      const res = await applyCoupon(promoInput);
      setPromoNote(res?.message || '');
    } catch (err) {
      setPromoNote(err?.message || 'Could not validate promo code.');
    }
  };

  return (
    <aside className={`order-summary ${compact ? 'order-summary--compact' : ''}`}>
      <h3>Order summary</h3>
      <div className="summary-items">
        {items.map(({ key, product, quantity, unit, price }) => (
          <div key={key || product.id}>
            <ProductImage src={product.image} alt={product.name} />
            <span>
              <b>{product.name}</b>
              <small>{unit || product.unit} · {quantity} × {formatINR(price ?? product.price)}</small>
            </span>
            <strong>{formatINR((price ?? product.price) * quantity)}</strong>
          </div>
        ))}
      </div>

      {showCoupon && (
        <form className="coupon-box" onSubmit={submitPromo}>
          <div className="coupon-box__row">
            <Tag size={15} />
            <input
              value={promoInput}
              onChange={(event) => setPromoInput(event.target.value)}
              placeholder="Promo code (e.g. FRESH150)"
              aria-label="Promo code"
            />
            {appliedCoupon ? (
              <button type="button" className="coupon-remove" onClick={() => { removeCoupon(); setPromoInput(''); setPromoNote(''); }}>
                Remove
              </button>
            ) : (
              <button type="submit">Apply</button>
            )}
          </div>
          {promoNote && <small className={`coupon-note ${appliedCoupon ? 'is-ok' : ''}`}>{promoNote}</small>}
        </form>
      )}

      <div className="summary-line"><span>Subtotal</span><b>{formatINR(subtotal)}</b></div>
      {itemSavings > 0 && (
        <div className="summary-line summary-discount"><span>Product savings</span><b>−{formatINR(itemSavings)}</b></div>
      )}
      <div className="summary-line">
        <span>Delivery</span>
        <b className={delivery === 0 ? 'free' : ''}>{delivery === 0 ? 'Free' : formatINR(delivery)}</b>
      </div>
      {couponDiscount > 0 && appliedCoupon && (
        <div className="summary-line summary-discount"><span>Promo ({appliedCoupon.code})</span><b>−{formatINR(couponDiscount)}</b></div>
      )}
      {autoDiscount > 0 && (
        <div className="summary-line summary-discount">
          <span>FreshCart {formatINR(storeConfig?.autoDiscountThreshold ?? 999)}+ saving</span>
          <b>−{formatINR(autoDiscount)}</b>
        </div>
      )}
      {taxAmount > 0 && (
        <div className="summary-line"><span>Tax ({taxRate}%)</span><b>{formatINR(taxAmount)}</b></div>
      )}
      <div className="summary-total"><span>Grand total</span><b>{formatINR(total)}</b></div>
      {subtotal > 0 && subtotal < freeDeliveryThreshold && (
        <div className="free-delivery">
          <Truck size={16} />
          <span>Add <b>{formatINR(freeDeliveryThreshold - subtotal)}</b> more for free delivery.</span>
        </div>
      )}
    </aside>
  );
}

export function CartPage() {
  const { cartItems, updateQuantity, removeFromCart, clearCart, toggleWishlist, wishlist } = useStore();
  const [confirmClear, setConfirmClear] = useState(false);

  usePageMeta('Your Basket', 'Review your FreshCart items, adjust quantities, apply promo codes, and proceed to checkout.');

  return (
    <PageMotion>
      <div className="shell page-top">
        <Breadcrumb items={[{ label: 'Your basket' }]} />
        <div className="cart-heading">
          <div>
            <p className="eyebrow">Almost there</p>
            <h1>Your basket</h1>
            <p>{cartItems.length ? 'A few beautiful things are on their way to you.' : 'Your favourite fresh things will appear here.'}</p>
          </div>
          {cartItems.length > 0 && (
            <div className="cart-heading__actions">
              {!confirmClear ? (
                <button type="button" className="text-button text-button--muted" onClick={() => setConfirmClear(true)}>
                  Clear basket
                </button>
              ) : (
                <div className="inline-confirm">
                  <span>Empty basket?</span>
                  <button type="button" className="confirm-yes" onClick={() => { clearCart(); setConfirmClear(false); }}>Yes, clear</button>
                  <button type="button" className="confirm-no" onClick={() => setConfirmClear(false)}>Keep</button>
                </div>
              )}
              <Link to="/shop" className="text-button"><ChevronLeft size={16} />Keep shopping</Link>
            </div>
          )}
        </div>
        {cartItems.length === 0 ? (
          <EmptyState icon={ShoppingBag} title="Your basket is waiting" copy="Fill it with good things for the week ahead." />
        ) : (
          <div className="cart-layout">
            <section className="cart-items">
              {cartItems.map(({ key, product, quantity, unit, price }) => {
                const isSaved = wishlist.includes(product.id);
                return (
                  <article className="cart-item" key={key}>
                    <Link to={`/product/${product.id}`}>
                      <ProductImage src={product.image} alt={product.name} />
                    </Link>
                    <div className="cart-item__info">
                      <Link to={`/product/${product.id}`}>{product.name}</Link>
                      <p>{product.brand} · {unit}</p>
                      <b>{formatINR(price)}</b>
                      <div className="cart-item__controls">
                        <button type="button" onClick={() => removeFromCart(key)}>
                          <Trash2 size={15} />Remove
                        </button>
                        {!isSaved && (
                          <button
                            type="button"
                            onClick={() => {
                              toggleWishlist(product.id);
                              removeFromCart(key);
                            }}
                          >
                            <Heart size={14} />Save for later
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="cart-item__right">
                      <QuantitySelector value={quantity} onChange={(value) => updateQuantity(key, value)} />
                      <strong>{formatINR(price * quantity)}</strong>
                    </div>
                  </article>
                );
              })}
            </section>
            <div>
              <OrderSummary items={cartItems} showCoupon />
              <Link className="btn-primary btn-primary--block checkout-link" to="/checkout">
                Proceed to checkout <ArrowRight size={17} />
              </Link>
              <p className="checkout-assurance">
                <ShieldCheck size={16} />
                {API_CONFIG.useMock ? 'Safe demo checkout experience.' : 'Verified pricing, live stock check, and secure checkout.'}
              </p>
            </div>
          </div>
        )}
      </div>
    </PageMotion>
  );
}

const initialForm = { name: '', phone: '', email: '', address: '', city: '', state: '', pin: '', instructions: '', payment: 'cod', deliverySlot: 'express-45' };

export function CheckoutPage() {
  const { cartItems, cartTotals, createOrder, profile, addresses, saveAddress, user, storeConfig, notify } = useStore();
  const defaultAddress = addresses.find((a) => a.isDefault) || addresses[0];
  const [form, setForm] = useState(() => ({
    ...initialForm,
    name: profile?.name && profile.name !== 'FreshCart neighbour' ? profile.name : user?.name || '',
    phone: profile?.phone || defaultAddress?.phone || '',
    email: profile?.email || user?.email || '',
    address: defaultAddress?.street || '',
    city: defaultAddress?.city || '',
    state: defaultAddress?.state || '',
    pin: defaultAddress?.pin || '',
    deliverySlot: storeConfig?.deliverySlots?.[0]?.id || 'express-45',
  }));
  const [saveNewAddress, setSaveNewAddress] = useState(true);
  const [errors, setErrors] = useState({});
  const [checkoutError, setCheckoutError] = useState('');
  const [serviceability, setServiceability] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const checkoutAttemptRef = useRef({ signature: '', key: '' });
  const navigate = useNavigate();

  usePageMeta('Checkout', 'Complete your FreshCart order with delivery details and order summary.');

  useEffect(() => {
    const defAddr = addresses.find((a) => a.isDefault) || addresses[0];
    setForm((prev) => ({
      ...prev,
      name: prev.name || (profile?.name && profile.name !== 'FreshCart neighbour' ? profile.name : user?.name || ''),
      email: prev.email || profile?.email || user?.email || '',
      phone: prev.phone || profile?.phone || defAddr?.phone || '',
      address: prev.address || defAddr?.street || '',
      city: prev.city || defAddr?.city || '',
      state: prev.state || defAddr?.state || '',
      pin: prev.pin || defAddr?.pin || '',
    }));
  }, [user, profile, addresses]);

  useEffect(() => {
    if (!/^\d{6}$/.test(form.pin.trim())) {
      setServiceability(null);
      return undefined;
    }
    let active = true;
    deliveryService
      .checkServiceability({ pin: form.pin.trim(), city: form.city.trim() })
      .then((res) => {
        if (active) setServiceability(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [form.pin, form.city]);

  const change = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const applySavedAddress = (addr) => {
    setForm((current) => ({
      ...current,
      name: addr.fullName || current.name,
      phone: addr.phone || current.phone,
      address: addr.street,
      city: addr.city,
      state: addr.state,
      pin: addr.pin,
    }));
    setErrors({});
  };

  const submit = async (event) => {
    event.preventDefault();
    setCheckoutError('');

    if (!API_CONFIG.useMock && !user) {
      const msg = 'Please sign in to your FreshCart account before placing an order.';
      setCheckoutError(msg);
      notify(msg, 'neutral');
      navigate('/login', { state: { from: '/checkout' } });
      return;
    }

    if (storeConfig?.maintenanceMode || storeConfig?.storeAvailable === false) {
      setCheckoutError('Storefront is temporarily paused for maintenance. Checkout will reopen shortly.');
      return;
    }

    const normalizedPhone = form.phone.replace(/[\s()-]/g, '').replace(/^\+91(?=\d{10}$)/, '');
    const normalizedPin = form.pin.replace(/\s+/g, '');

    const next = {};
    ['name', 'phone', 'email', 'address', 'city', 'state', 'pin'].forEach((field) => {
      if (!form[field].trim()) next[field] = 'Required';
    });
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email';
    if (form.phone && !/^\d{10}$/.test(normalizedPhone)) next.phone = 'Use a 10-digit phone number';
    if (form.pin && !/^\d{6}$/.test(normalizedPin)) next.pin = 'Use a 6-digit PIN code';
    setErrors(next);
    if (Object.keys(next).length) return;

    const normalizedCustomer = {
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      phone: normalizedPhone,
      address: form.address.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pin: normalizedPin,
    };

    const cartSignature = `${cartItems.map((i) => `${i.id}:${i.unit}:${i.quantity}`).join('|')}|${cartTotals.appliedCoupon?.code || ''}|${form.payment}`;
    if (checkoutAttemptRef.current.signature !== cartSignature || !checkoutAttemptRef.current.key) {
      checkoutAttemptRef.current = {
        signature: cartSignature,
        key: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `idem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      };
    }

    setSubmitting(true);
    try {
      if (saveNewAddress && addresses.every((a) => a.street !== normalizedCustomer.address || a.pin !== normalizedPin)) {
        await saveAddress({
          label: 'Home',
          fullName: normalizedCustomer.name,
          phone: normalizedPhone,
          street: normalizedCustomer.address,
          city: normalizedCustomer.city,
          state: normalizedCustomer.state,
          pin: normalizedPin,
          isDefault: addresses.length === 0,
        }).catch(() => {});
      }

      const order = await createOrder({
        customer: normalizedCustomer,
        address: `${normalizedCustomer.address}, ${normalizedCustomer.city}, ${normalizedCustomer.state} – ${normalizedPin}`,
        deliverySlot: form.deliverySlot,
        subtotal: cartTotals.subtotal,
        delivery: cartTotals.delivery,
        discount: cartTotals.discount,
        couponCode: cartTotals.appliedCoupon?.code || '',
        total: cartTotals.total,
        payment: form.payment,
        idempotencyKey: checkoutAttemptRef.current.key,
      });
      checkoutAttemptRef.current = { signature: '', key: '' };

      const targetOrderId = order.orderId || order.id;

      if (!API_CONFIG.useMock && (form.payment === 'online' || form.payment === 'upi')) {
        try {
          const gw = await orderService.createPaymentOrder(targetOrderId);
          if (typeof window !== 'undefined' && typeof window.Razorpay === 'function' && gw?.keyId) {
            await new Promise((resolve) => {
              const rzp = new window.Razorpay({
                key: gw.keyId,
                amount: gw.amount,
                currency: gw.currency,
                order_id: gw.providerOrderId,
                name: storeConfig?.storeName || 'FreshCart',
                description: `Order #${targetOrderId}`,
                handler: async (resp) => {
                  try {
                    await orderService.verifyPayment({
                      orderId: targetOrderId,
                      providerOrderId: resp.razorpay_order_id,
                      providerPaymentId: resp.razorpay_payment_id,
                      signature: resp.razorpay_signature,
                    });
                  } finally {
                    resolve();
                  }
                },
                modal: { ondismiss: resolve },
              });
              rzp.open();
            });
          } else {
            notify('Order created — online gateway payment pending verification.', 'neutral');
          }
        } catch (gwErr) {
          notify(gwErr?.message || 'Order saved with pending payment status.', 'neutral');
        }
      }

      navigate(`/order-success/${targetOrderId}`);
    } catch (err) {
      const msg = err?.message || 'Could not place your order right now. Please try again.';
      setCheckoutError(msg);
      notify(msg, 'neutral');
    } finally {
      setSubmitting(false);
    }
  };

  if (!cartItems.length) {
    return (
      <PageMotion>
        <div className="shell page-top">
          <EmptyState title="There’s nothing to check out" copy="Add a few groceries first, then come back here." />
        </div>
      </PageMotion>
    );
  }

  const field = (name, label, type = 'text', placeholder = '') => (
    <label className={errors[name] ? 'has-error' : ''}>
      <span>{label}</span>
      <input name={name} type={type} value={form[name]} onChange={change} placeholder={placeholder} />
      {errors[name] && <small>{errors[name]}</small>}
    </label>
  );

  return (
    <PageMotion>
      <div className="shell page-top">
        <Breadcrumb items={[{ label: 'Your basket', to: '/cart' }, { label: 'Checkout' }]} />
        <div className="checkout-heading">
          <p className="eyebrow">One last step</p>
          <h1>Checkout</h1>
          <p>Everything looks good. Tell us where it’s going.</p>
        </div>

        {!API_CONFIG.useMock && !user && (
          <div className="auth-signed-banner" style={{ marginBottom: 18 }}>
            <span>Sign in to link this order to your customer account and track deliveries in real time.</span>
            <Link to="/login" state={{ from: '/checkout' }} className="btn-primary btn-primary--sm">
              Sign in to continue <ArrowRight size={15} />
            </Link>
          </div>
        )}

        {(storeConfig?.maintenanceMode || storeConfig?.storeAvailable === false) && (
          <div className="auth-notice" style={{ marginBottom: 18 }}>
            <AlertTriangle size={16} />
            <span>Store checkout is temporarily paused for maintenance.</span>
          </div>
        )}

        {checkoutError && (
          <div className="auth-notice" style={{ marginBottom: 18, borderColor: '#e2a39e', background: '#fff5f4', color: '#9c2b23' }} role="alert">
            <AlertTriangle size={16} />
            <span>{checkoutError}</span>
          </div>
        )}

        <form className="checkout-layout" onSubmit={submit}>
          <div className="checkout-form">
            <section className="form-card">
              <h2>Customer information</h2>
              <div className="form-grid">
                {field('name', 'Full name', 'text', 'Your name')}
                {field('phone', 'Phone number', 'tel', '10-digit mobile number')}
                {field('email', 'Email address', 'email', 'you@example.com')}
              </div>
            </section>

            <section className="form-card">
              <h2>Delivery address</h2>
              {addresses.length > 0 && (
                <div className="saved-address-picker">
                  <p>Saved addresses</p>
                  <div>
                    {addresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        className={`saved-addr-chip ${form.address === addr.street && form.pin === addr.pin ? 'is-selected' : ''}`}
                        onClick={() => applySavedAddress(addr)}
                      >
                        <b>{addr.label || 'Saved'}</b>
                        <span>{addr.street}, {addr.city} – {addr.pin}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="form-grid">
                {field('address', 'House / flat / street', 'text', 'Where should we deliver?')}
                <span className="form-spacer" />
                {field('city', 'City', 'text', 'Your city')}
                {field('state', 'State', 'text', 'Your state')}
                {field('pin', 'PIN code', 'text', '6-digit PIN code')}
              </div>
              {serviceability && (
                <small style={{ display: 'block', marginTop: 8, color: serviceability.serviceable ? '#204d31' : '#9c5700', fontWeight: 700 }}>
                  {serviceability.serviceable
                    ? `Express delivery available (ETA ~${serviceability.etaMinutes || storeConfig?.expressEtaMinutes || 45} mins)`
                    : 'Standard scheduled delivery applies for this PIN code'}
                </small>
              )}
              <label className="checkbox-inline">
                <input type="checkbox" checked={saveNewAddress} onChange={(e) => setSaveNewAddress(e.target.checked)} />
                <span>Save this delivery address for future orders</span>
              </label>

              {storeConfig?.deliverySlots?.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <p style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Preferred delivery slot</p>
                  <div className="payment-options">
                    {storeConfig.deliverySlots.map((slot) => (
                      <label key={slot.id} className={form.deliverySlot === slot.id ? 'is-selected' : ''}>
                        <input
                          type="radio"
                          name="deliverySlot"
                          value={slot.id}
                          checked={form.deliverySlot === slot.id}
                          onChange={change}
                        />
                        <Clock3 size={18} />
                        <span><b>{slot.label}</b><small>{slot.window}</small></span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <label className="full-label">
                <span>Delivery instructions <i>(optional)</i></span>
                <textarea name="instructions" value={form.instructions} onChange={change} placeholder="Gate code, preferred drop-off spot, or a helpful note." />
              </label>
            </section>

            <section className="form-card">
              <h2>Payment method</h2>
              <p className="form-help">
                {API_CONFIG.useMock ? 'Demo payment options enabled in local preview.' : 'Pay via Cash on Delivery or online payment gateway.'}
              </p>
              <div className="payment-options">
                {[
                  { id: 'cod', icon: WalletCards, title: 'Cash on Delivery', copy: 'Pay cleanly when your order arrives.' },
                  { id: 'upi', icon: CreditCard, title: 'UPI', copy: 'Instant UPI verification via Razorpay.' },
                  { id: 'online', icon: CreditCard, title: 'Card / Netbanking', copy: 'Secured Razorpay gateway checkout.' },
                ].map(({ id, icon: Icon, title, copy }) => (
                  <label key={id} className={form.payment === id ? 'is-selected' : ''}>
                    <input type="radio" name="payment" value={id} checked={form.payment === id} onChange={change} />
                    <Icon size={19} />
                    <span><b>{title}</b><small>{copy}</small></span>
                  </label>
                ))}
              </div>
            </section>
          </div>

          <div className="checkout-summary">
            <OrderSummary items={cartItems} showCoupon />
            <button
              className="btn-primary btn-primary--block"
              type="submit"
              disabled={submitting || storeConfig?.maintenanceMode || storeConfig?.storeAvailable === false}
            >
              {submitting ? 'Placing order…' : 'Place order'} <ArrowRight size={17} />
            </button>
            <p><ShieldCheck size={15} />Server-verified stock and pricing on order confirmation.</p>
          </div>
        </form>
      </div>
    </PageMotion>
  );
}

export function SuccessPage() {
  const { orderId } = useParams();
  const { orders, getProductById, cancelOrder, requestReturn, notify, user } = useStore();
  const localOrder = orders.find((item) => item.orderId === orderId || item.id === orderId) || null;
  const [liveOrder, setLiveOrder] = useState(localOrder);
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [showReturnBox, setShowReturnBox] = useState(false);

  const order = liveOrder && (liveOrder.orderId === orderId || liveOrder.id === orderId) ? liveOrder : localOrder;

  useEffect(() => {
    if (API_CONFIG.useMock || !user || !orderId) return undefined;
    let active = true;
    setLoadingOrder(true);
    orderService
      .fetchOrderById(orderId)
      .then((res) => {
        if (active && res) setLiveOrder(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingOrder(false);
      });
    return () => {
      active = false;
    };
  }, [orderId, user]);

  usePageMeta(order ? `Order #${order.orderId || order.id}` : 'Order Details', 'FreshCart order confirmation, tracking, and summary.');

  if (!order && loadingOrder) {
    return (
      <PageMotion>
        <div className="shell page-top" style={{ padding: '60px 0', textAlign: 'center', color: '#6c776b' }}>
          Loading order details…
        </div>
      </PageMotion>
    );
  }

  if (!order) {
    return (
      <PageMotion>
        <div className="shell page-top">
          <EmptyState title="We can’t find that order" copy="It may require signing into the account that placed it." actionLabel="View your orders" to="/orders" />
        </div>
      </PageMotion>
    );
  }

  const displayId = order.orderId || order.id;
  const displayDate = order.createdAt || order.date;
  const statusCode = order.orderStatus || 'preparing';
  const cancellable = ['pending', 'confirmed', 'processing', 'preparing', 'packed'].includes(statusCode);
  const returnEligible = statusCode === 'delivered' && (!order.returnRequest?.status || order.returnRequest.status === 'none');

  const items = (order.items || []).map((item) => {
    const prod = getProductById(item.productId || item.id);
    return {
      key: item.key || `${item.productId || item.id}-${item.unit}`,
      id: item.productId || item.id || prod?.id,
      name: item.name || prod?.name || 'Grocery Item',
      image: item.image || prod?.image || '',
      unit: item.unit || prod?.unit || '',
      quantity: item.quantity,
      price: item.price ?? prod?.price ?? 0,
    };
  });

  const handleCancel = async () => {
    setActionBusy(true);
    try {
      const updated = await cancelOrder(displayId, 'Cancelled by customer');
      if (updated) setLiveOrder(updated);
    } catch (err) {
      notify(err?.message || 'Unable to cancel order.', 'neutral');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    if (returnReason.trim().length < 5) {
      notify('Please enter a short reason (at least 5 characters).', 'neutral');
      return;
    }
    setActionBusy(true);
    try {
      const updated = await requestReturn(displayId, { reason: returnReason.trim() });
      if (updated) setLiveOrder(updated);
      setShowReturnBox(false);
      setReturnReason('');
    } catch (err) {
      notify(err?.message || 'Unable to submit return request.', 'neutral');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <PageMotion>
      <div className="shell page-top success-page">
        <motion.div initial={{ scale: 0.86, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 13 }} className="success-icon">
          <CheckCircle2 size={46} />
        </motion.div>
        <p className="eyebrow">Order confirmed</p>
        <h1>{statusCode === 'cancelled' ? 'Order cancelled' : statusCode === 'delivered' ? 'Delivered to your door.' : 'Your fresh things are on their way.'}</h1>
        <p className="success-lead">Thanks, {(order.customer?.name || 'neighbour').split(' ')[0]}. Track live fulfillment updates below.</p>

        <div className="success-grid">
          <section>
            <div className="success-order-head">
              <span>Order <b>#{displayId}</b></span>
              <span>{displayDate ? new Date(displayDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</span>
            </div>
            <div className="success-products">
              {items.map((item) => (
                <div key={item.key}>
                  <ProductImage src={item.image} alt={item.name} />
                  <span><b>{item.name}</b><small>{item.quantity} × {item.unit}</small></span>
                  <strong>{formatINR(item.price * item.quantity)}</strong>
                </div>
              ))}
            </div>
            {order.discount > 0 && (
              <div className="summary-line summary-discount" style={{ padding: '6px 20px' }}>
                <span>Discount applied</span>
                <b>−{formatINR(order.discount)}</b>
              </div>
            )}
            <div className="success-total"><span>Total</span><b>{formatINR(order.total)}</b></div>
          </section>

          <aside>
            <div><MapPin size={20} /><span><small>Delivering to</small><b>{order.address}</b></span></div>
            <div><Truck size={20} /><span><small>Order status</small><b>{order.status || statusCode}</b></span></div>
            {order.tracking?.trackingNumber && (
              <div>
                <ClipboardList size={20} />
                <span>
                  <small>{order.tracking.courier || 'Courier tracking'}</small>
                  <b>{order.tracking.trackingNumber}</b>
                </span>
              </div>
            )}
            <div>
              <WalletCards size={20} />
              <span>
                <small>Payment ({order.paymentStatus || 'pending'})</small>
                <b style={{ textTransform: 'uppercase' }}>{order.paymentMethod || order.payment}</b>
              </span>
            </div>

            {cancellable && (
              <button type="button" className="btn-outline btn-outline--sm" disabled={actionBusy} onClick={handleCancel}>
                {actionBusy ? 'Cancelling…' : 'Cancel order'}
              </button>
            )}

            {returnEligible && !showReturnBox && (
              <button type="button" className="btn-outline btn-outline--sm" onClick={() => setShowReturnBox(true)}>
                <RotateCcw size={14} /> Request return
              </button>
            )}

            {order.returnRequest?.status && order.returnRequest.status !== 'none' && (
              <div>
                <RotateCcw size={18} />
                <span><small>Return status</small><b style={{ textTransform: 'capitalize' }}>{order.returnRequest.status}</b></span>
              </div>
            )}
          </aside>
        </div>

        {showReturnBox && (
          <form className="form-card" style={{ marginTop: 20, maxWidth: 540, marginInline: 'auto', textAlign: 'left' }} onSubmit={handleReturnSubmit}>
            <h3 style={{ marginBottom: 8 }}>Request Order Return</h3>
            <label className="full-label" style={{ display: 'grid', gap: 6 }}>
              <span>Reason for return</span>
              <textarea required value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="Describe damaged or missing items..." />
            </label>
            <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
              <button type="button" className="btn-outline btn-outline--sm" onClick={() => setShowReturnBox(false)}>Cancel</button>
              <button type="submit" className="btn-primary btn-primary--sm" disabled={actionBusy}>Submit Return Request</button>
            </div>
          </form>
        )}

        {order.tracking?.timeline?.length > 0 && (
          <div className="form-card" style={{ marginTop: 24, textAlign: 'left' }}>
            <h3 style={{ marginBottom: 12 }}>Delivery Timeline</h3>
            <div style={{ display: 'grid', gap: 10 }}>
              {order.tracking.timeline.map((step, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, paddingBottom: 8, borderBottom: '1px solid #e4e9e0' }}>
                  <div>
                    <b style={{ fontSize: 13 }}>{step.label || step.status}</b>
                    {step.note && <div style={{ fontSize: 12, color: '#6c776b' }}>{step.note}</div>}
                  </div>
                  <small style={{ color: '#6c776b' }}>
                    {step.timestamp ? new Date(step.timestamp).toLocaleString('en-IN') : ''}
                  </small>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="success-actions">
          <Link to="/orders" className="btn-outline">View order history</Link>
          <Link to="/shop" className="btn-primary">Continue shopping <ArrowRight size={17} /></Link>
        </div>
      </div>
    </PageMotion>
  );
}
