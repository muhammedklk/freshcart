import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, Heart, LogOut, Mail, MapPin, PackageCheck, Phone, Plus, Search, Settings2, ShoppingBag, Sprout, Trash2, Truck, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { API_CONFIG } from '../config/api';
import { formatINR } from '../utils/format';
import { Breadcrumb, EmptyState, PageMotion, ProductImage, SectionHead } from '../components/UI';
import { useStore } from '../context/StoreContext';
import { usePageMeta } from '../hooks/usePageMeta';

export function WishlistPage() {
  const { wishlist, moveToCart, clearWishlist, toggleWishlist, getProductById } = useStore();
  const items = wishlist.map(getProductById).filter(Boolean);

  usePageMeta('My Wishlist', 'Your saved favourite groceries on FreshCart.');

  return (
    <PageMotion>
      <div className="shell page-top">
        <Breadcrumb items={[{ label: 'Wishlist' }]} />
        <div className="cart-heading">
          <div>
            <p className="eyebrow">Your saved things</p>
            <h1>Wishlist {items.length > 0 && `(${items.length})`}</h1>
            <p>Keep all the fresh things you’re thinking about in one happy place.</p>
          </div>
          {items.length > 0 && (
            <button type="button" className="text-button text-button--muted" onClick={clearWishlist}>
              Clear wishlist
            </button>
          )}
        </div>
        {items.length ? (
          <div className="wishlist-grid-wrap">
            <div className="product-grid">
              {items.map((product) => (
                <article className="product-card" key={product.id}>
                  <div className="product-media">
                    <Link className="product-image" to={`/product/${product.id}`}>
                      <ProductImage src={product.image} alt={product.name} />
                      {product.badge && <span className="discount-chip">{product.badge}</span>}
                    </Link>
                    <button
                      type="button"
                      className="wish-btn is-active"
                      aria-label={`Remove ${product.name} from wishlist`}
                      onClick={() => toggleWishlist(product.id)}
                    >
                      <Trash2 size={15} />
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
                      <div className="price">
                        <strong>{formatINR(product.price)}</strong>
                        {product.originalPrice && <del>{formatINR(product.originalPrice)}</del>}
                      </div>
                    </div>
                    <button type="button" className="btn-add" onClick={() => moveToCart(product.id)}>
                      <ShoppingBag size={14} /> Move to basket
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState
            icon={Heart}
            title="Your wishlist is looking a little quiet"
            copy="Save the fresh things you want to come back to."
            actionLabel="Find your favourites"
          />
        )}
      </div>
    </PageMotion>
  );
}

export function OrdersPage() {
  const { orders, refreshOrders, user } = useStore();
  usePageMeta('Order History', 'Track and review your FreshCart orders.');

  useEffect(() => {
    if (!API_CONFIG.useMock && user) {
      refreshOrders().catch(() => {});
    }
  }, [user, refreshOrders]);

  return (
    <PageMotion>
      <div className="shell page-top">
        <Breadcrumb items={[{ label: 'Order history' }]} />
        <div className="simple-heading">
          <p className="eyebrow">All your good things</p>
          <h1>Order history</h1>
          <p>See the fresh baskets you’ve sent your way.</p>
        </div>
        {orders.length ? (
          <div className="orders-list">
            {orders.map((order) => (
              <OrderRow order={order} key={order.orderId || order.id} />
            ))}
          </div>
        ) : (
          <EmptyState icon={ShoppingBag} title="No orders yet" copy="Your completed FreshCart orders will be right here." actionLabel="Start shopping" />
        )}
      </div>
    </PageMotion>
  );
}

function OrderRow({ order }) {
  const { getProductById } = useStore();
  const displayId = order.orderId || order.id;
  const displayDate = order.createdAt || order.date;
  const items = (order.items || []).map((item) => {
    const prod = getProductById(item.productId || item.id);
    return {
      key: item.key || `${item.productId || item.id}-${item.unit}`,
      name: item.name || prod?.name || 'Grocery Item',
      image: item.image || prod?.image || '',
    };
  });
  return (
    <article className="order-row">
      <div className="order-row__head">
        <span>
          <b>#{displayId}</b>
          <small>{displayDate ? new Date(displayDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</small>
        </span>
        <em>{order.status || order.orderStatus}</em>
      </div>
      <div className="order-row__body">
        <div className="order-thumbs">
          {items.slice(0, 4).map((item) => (
            <ProductImage key={item.key} src={item.image} alt={item.name} />
          ))}
        </div>
        <p>{items.map((item) => item.name).slice(0, 3).join(', ')}{items.length > 3 && ` +${items.length - 3} more`}</p>
        <strong>{formatINR(order.total)}</strong>
        <Link to={`/orders/${displayId}`}>View details <ArrowRight size={15} /></Link>
      </div>
    </article>
  );
}

const emptyAddr = { label: 'Home', fullName: '', phone: '', street: '', city: '', state: '', pin: '', isDefault: false };

export function AccountPage() {
  const { orders, wishlist, user, logout, profile, saveProfile, addresses, saveAddress, deleteAddress, setDefaultAddress } = useStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState('profile');
  const [form, setForm] = useState(() => ({
    name: profile?.name || 'FreshCart neighbour',
    email: profile?.email || '',
    phone: profile?.phone || '',
  }));
  const [saved, setSaved] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [addrOpen, setAddrOpen] = useState(false);
  const [addrForm, setAddrForm] = useState(emptyAddr);
  const [addrErr, setAddrErr] = useState('');
  const [settings, setSettings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('freshcart-settings')) || { emailUpdates: true, orderUpdates: true };
    } catch {
      return { emailUpdates: true, orderUpdates: true };
    }
  });

  usePageMeta('My Account', 'Manage your FreshCart profile, saved delivery addresses, orders, and preferences.');

  useEffect(() => {
    setForm({
      name: profile?.name || user?.name || 'FreshCart neighbour',
      email: profile?.email || user?.email || '',
      phone: profile?.phone || user?.phone || '',
    });
  }, [profile, user]);

  const save = async (event) => {
    event.preventDefault();
    setProfileErr('');
    setSaved('');
    if (!form.name.trim()) {
      setProfileErr('Please enter your name.');
      return;
    }
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      setProfileErr('Please enter a valid email address.');
      return;
    }
    if (form.phone && !/^\d{10}$/.test(form.phone.replace(/\D/g, ''))) {
      setProfileErr('Phone number must be 10 digits.');
      return;
    }
    try {
      await saveProfile(form);
      setSaved(API_CONFIG.useMock ? 'Profile saved locally for this browser session.' : 'Profile updated and synced to your account.');
    } catch (err) {
      setProfileErr(err?.message || 'Could not update profile.');
    }
  };

  const submitAddress = async (event) => {
    event.preventDefault();
    setAddrErr('');
    if (!addrForm.fullName.trim() || !addrForm.street.trim() || !addrForm.city.trim() || !addrForm.state.trim()) {
      setAddrErr('Please fill in recipient name, street address, city, and state.');
      return;
    }
    if (!/^\d{10}$/.test(addrForm.phone.replace(/\D/g, ''))) {
      setAddrErr('Please enter a 10-digit phone number.');
      return;
    }
    if (!/^\d{6}$/.test(addrForm.pin.trim())) {
      setAddrErr('Please enter a 6-digit PIN code.');
      return;
    }
    await saveAddress(addrForm);
    setAddrForm(emptyAddr);
    setAddrOpen(false);
  };

  const toggleSetting = (key) => {
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    try {
      localStorage.setItem('freshcart-settings', JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const tabs = [
    { id: 'profile', label: 'Personal details', icon: UserRound },
    { id: 'addresses', label: `Saved addresses (${addresses.length})`, icon: MapPin },
    { id: 'orders', label: `My orders (${orders.length})`, icon: PackageCheck },
    { id: 'settings', label: 'Account settings', icon: Settings2 },
  ];

  return (
    <PageMotion>
      <div className="shell page-top">
        <Breadcrumb items={[{ label: 'My account' }]} />
        <div className="account-hero">
          <div className="account-avatar"><UserRound size={27} /></div>
          <div>
            <p className="eyebrow">{user ? (API_CONFIG.useMock ? 'Demo account signed in' : 'Member account') : 'Guest profile'}</p>
            <h1>{form.name || user?.name || 'FreshCart neighbour'}</h1>
            <p>{user ? user.email : 'Sign in or manage your profile, addresses, and orders.'}</p>
          </div>
          <div className="account-stats">
            <span><b>{orders.length}</b> orders</span>
            <span><b>{wishlist.length}</b> saved</span>
            {user ? (
              <button
                type="button"
                className="btn-outline btn-outline--sm"
                onClick={() => { logout(); navigate('/'); }}
              >
                <LogOut size={14} /> Sign out
              </button>
            ) : (
              <Link to="/login" className="btn-primary btn-primary--sm">Sign in</Link>
            )}
          </div>
        </div>

        <div className="account-layout">
          <aside className="account-tabs">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button type="button" className={tab === id ? 'is-active' : ''} key={id} onClick={() => setTab(id)}>
                <Icon size={18} />{label}
              </button>
            ))}
          </aside>

          <section className="account-panel">
            {tab === 'profile' && (
              <form onSubmit={save}>
                <h2>Personal details</h2>
                <p>Keep your profile up to date. Ready to connect to a backend user API.</p>
                <div className="form-grid">
                  <label>
                    <span>Full name</span>
                    <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                  </label>
                  <label>
                    <span>Email address</span>
                    <input type="email" value={form.email} placeholder="you@example.com" onChange={(event) => setForm({ ...form, email: event.target.value })} />
                  </label>
                  <label>
                    <span>Phone number</span>
                    <input type="tel" value={form.phone} placeholder="10-digit mobile number" onChange={(event) => setForm({ ...form, phone: event.target.value })} />
                  </label>
                </div>
                {profileErr && <p className="auth-error">{profileErr}</p>}
                <button type="submit" className="btn-primary">Save changes</button>
                {saved && <small className="form-success">{saved}</small>}
              </form>
            )}

            {tab === 'addresses' && (
              <div>
                <div className="panel-head-row">
                  <div>
                    <h2>Saved addresses</h2>
                    <p>Manage delivery addresses used during checkout.</p>
                  </div>
                  <button
                    type="button"
                    className="btn-primary btn-primary--sm"
                    onClick={() => {
                      setAddrForm(emptyAddr);
                      setAddrOpen((v) => !v);
                    }}
                  >
                    <Plus size={15} /> {addrOpen ? 'Cancel' : 'Add address'}
                  </button>
                </div>

                {addrOpen && (
                  <form className="address-form" onSubmit={submitAddress}>
                    <div className="form-grid">
                      <label>
                        <span>Label (e.g. Home, Work)</span>
                        <input value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} />
                      </label>
                      <label>
                        <span>Recipient name</span>
                        <input value={addrForm.fullName} onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })} placeholder="Full name" />
                      </label>
                      <label>
                        <span>Phone number</span>
                        <input type="tel" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} placeholder="10-digit phone" />
                      </label>
                      <label>
                        <span>PIN code</span>
                        <input value={addrForm.pin} onChange={(e) => setAddrForm({ ...addrForm, pin: e.target.value })} placeholder="6-digit PIN" />
                      </label>
                      <label>
                        <span>Street / Flat / Building</span>
                        <input value={addrForm.street} onChange={(e) => setAddrForm({ ...addrForm, street: e.target.value })} placeholder="House & street" />
                      </label>
                      <label>
                        <span>City</span>
                        <input value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} placeholder="City" />
                      </label>
                      <label>
                        <span>State</span>
                        <input value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} placeholder="State" />
                      </label>
                    </div>
                    <label className="checkbox-inline">
                      <input type="checkbox" checked={addrForm.isDefault} onChange={(e) => setAddrForm({ ...addrForm, isDefault: e.target.checked })} />
                      <span>Set as default delivery address</span>
                    </label>
                    {addrErr && <p className="auth-error">{addrErr}</p>}
                    <button type="submit" className="btn-primary">Save address</button>
                  </form>
                )}

                {addresses.length === 0 ? (
                  <div className="address-empty">
                    <MapPin size={23} />
                    <b>No saved addresses yet</b>
                    <p>Add an address here or save one during checkout for one-click selection later.</p>
                  </div>
                ) : (
                  <div className="address-list">
                    {addresses.map((addr) => (
                      <article key={addr.id} className={`address-card ${addr.isDefault ? 'is-default' : ''}`}>
                        <div>
                          <div className="address-card__head">
                            <b>{addr.label || 'Address'}</b>
                            {addr.isDefault && <span>Default</span>}
                          </div>
                          <p>{addr.fullName} · {addr.phone}</p>
                          <p>{addr.street}, {addr.city}, {addr.state} – {addr.pin}</p>
                        </div>
                        <div className="address-card__actions">
                          {!addr.isDefault && (
                            <button type="button" onClick={() => setDefaultAddress(addr.id)}>Make default</button>
                          )}
                          <button type="button" onClick={() => { setAddrForm(addr); setAddrOpen(true); }}>Edit</button>
                          <button type="button" className="danger" onClick={() => deleteAddress(addr.id)}>Delete</button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'orders' && (
              <div>
                <h2>My orders</h2>
                <p>View past demo orders and open detailed summaries.</p>
                {orders.length ? (
                  <div className="orders-list account-orders">
                    {orders.map((order) => (
                      <OrderRow key={order.orderId || order.id} order={order} />
                    ))}
                  </div>
                ) : (
                  <EmptyState title="No orders yet" copy="Your completed FreshCart orders will show up here." />
                )}
              </div>
            )}

            {tab === 'settings' && (
              <div>
                <h2>Account settings</h2>
                <p>Manage notifications and browser preferences.</p>
                <div className="settings-list">
                  <div>
                    <span><b>Email updates</b><small>Receive seasonal notes and special offers.</small></span>
                    <input type="checkbox" checked={settings.emailUpdates} onChange={() => toggleSetting('emailUpdates')} aria-label="Email updates" />
                  </div>
                  <div>
                    <span><b>Order updates</b><small>Get timely delivery and packing updates.</small></span>
                    <input type="checkbox" checked={settings.orderUpdates} onChange={() => toggleSetting('orderUpdates')} aria-label="Order updates" />
                  </div>
                </div>
                <p className="panel-note">Preferences are saved in browser storage for this frontend demo. Backend APIs can persist them per user account.</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </PageMotion>
  );
}

export function AboutPage() {
  usePageMeta('About FreshCart', 'Learn how FreshCart connects local growers with everyday kitchens.');
  return (
    <PageMotion>
      <div className="shell page-top">
        <Breadcrumb items={[{ label: 'About us' }]} />
        <section className="about-hero">
          <div>
            <p className="eyebrow">FreshCart, from the ground up</p>
            <h1>Good food brings out the <i>good in us.</i></h1>
            <p>We’re here to make everyday grocery shopping feel more considered, more human, and a whole lot fresher.</p>
            <Link to="/shop" className="btn-primary">Find something good <ArrowRight size={17} /></Link>
          </div>
          <img src="https://images.unsplash.com/photo-1488459716781-31db52582fe9?auto=format&fit=crop&w=1200&q=85" alt="Fresh produce at a farmer market" />
        </section>
        <section className="story-section">
          <p className="eyebrow">Our story</p>
          <h2>A softer approach to the weekly shop.</h2>
          <div>
            <p>FreshCart started with a simple belief: the food we buy every week should feel connected to the people who grew it, the hands that prepared it, and the people we gather with.</p>
            <p>We bring together dependable local growers, thoughtful makers, and the everyday essentials that make a kitchen feel like home.</p>
          </div>
        </section>
        <section className="values-grid">
          {[
            { icon: Sprout, title: 'Fresh by nature', text: 'We obsess over seasonality, quality, and the simple joy of ingredients at their best.' },
            { icon: Heart, title: 'Care in the details', text: 'From selection to delivery, each decision is designed to make your day a little easier.' },
            { icon: Truck, title: 'Closer to growers', text: 'Building fairer, more transparent relationships with the people who grow our food.' },
          ].map(({ icon: Icon, title, text }) => (
            <article key={title}>
              <span><Icon size={22} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </section>
        <section className="farm-section">
          <img src="https://images.unsplash.com/photo-1464226184884-fa280b87c399?auto=format&fit=crop&w=1200&q=85" alt="Farmer tending green vegetables" />
          <div>
            <p className="eyebrow">Better for the people behind the food</p>
            <h2>Supporting farmers means supporting fresher food.</h2>
            <p>We choose partners who grow responsibly and pay them fairly—so every basket is part of a more resilient local food system.</p>
            <Link to="/contact" className="text-button">Learn about our partners <ArrowRight size={16} /></Link>
          </div>
        </section>
      </div>
    </PageMotion>
  );
}

const faqs = [
  { q: 'Where does FreshCart deliver?', a: 'FreshCart is a demo storefront supporting city/PIN selection across major Indian metros. Delivery coverage and slot availability connect to a service-area API in production.' },
  { q: 'What is your freshness promise?', a: 'If an item does not meet your expectations, contact our support team within 24 hours and we will help make it right.' },
  { q: 'How are chilled items packed?', a: 'Dairy, meat and seafood are kept in temperature-conscious packaging and prepared close to their dispatch window.' },
  { q: 'Can I change or cancel an order?', a: 'For this demo, orders appear instantly in your local history. In production, this would be available until packing begins.' },
  { q: 'Do you process payments?', a: 'No. This is a front-end demo. Cash on Delivery, UPI and online options are interface examples prepared for payment gateway integration.' },
];

export function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  usePageMeta('Contact Us', 'Reach out to FreshCart support for delivery, orders, or partner inquiries.');

  const submit = (event) => {
    event.preventDefault();
    setNotice('');
    setError('');
    if (!form.name.trim() || !/^\S+@\S+\.\S+$/.test(form.email.trim()) || !form.message.trim()) {
      setError('Please complete your name, valid email, and message.');
      return;
    }
    setNotice('Thanks — your demo message is ready for a support integration.');
    setForm({ name: '', email: '', message: '' });
  };

  return (
    <PageMotion>
      <div className="shell page-top">
        <Breadcrumb items={[{ label: 'Contact us' }]} />
        <section className="contact-hero">
          <p className="eyebrow">We’re all ears</p>
          <h1>How can we help?</h1>
          <p>Questions about your basket, a fresh find, or simply want to say hello? We’d love to hear from you.</p>
        </section>
        <div className="contact-layout">
          <form className="contact-form" onSubmit={submit}>
            <h2>Send us a note</h2>
            <label><span>Your name</span><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Your name" /></label>
            <label><span>Email address</span><input value={form.email} type="email" onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="you@example.com" /></label>
            <label><span>How can we help?</span><textarea value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} placeholder="Tell us what’s on your mind." /></label>
            {error && <p className="auth-error">{error}</p>}
            <button type="submit" className="btn-primary">Send message <ArrowRight size={17} /></button>
            {notice && <p className="form-success">{notice}</p>}
          </form>
          <aside className="contact-info">
            <div><Mail size={20} /><span><small>Email us</small><a href="mailto:hello@freshcart.demo">hello@freshcart.demo</a></span></div>
            <div><Phone size={20} /><span><small>Call us</small><a href="tel:+918000000000">+91 80000 00000</a></span></div>
            <div><MapPin size={20} /><span><small>Our home</small><b>Indiranagar, Bengaluru<br />Karnataka 560038</b></span></div>
            <div className="support-hours"><b>Customer care</b><p>Mon–Sun · 8:00 am–9:00 pm<br />We usually reply within a few hours.</p></div>
          </aside>
        </div>
        <section className="faq-section">
          <SectionHead eyebrow="Helpful things to know" title="Frequently asked questions" />
          <FaqList />
        </section>
      </div>
    </PageMotion>
  );
}

const FaqList = () => (
  <div className="faq-list">
    {faqs.map((faq) => (
      <details key={faq.q}>
        <summary>{faq.q}<ChevronDown size={19} /></summary>
        <p>{faq.a}</p>
      </details>
    ))}
  </div>
);

const policyCopy = {
  faq: {
    eyebrow: 'Need a hand?',
    title: 'Frequently asked questions',
    intro: 'A few answers to the things FreshCart neighbours ask us most.',
  },
  privacy: {
    eyebrow: 'Your data, explained',
    title: 'Privacy policy',
    intro: 'This frontend demo stores basket, wishlist, order, and profile details only in your browser’s local storage.',
    sections: [
      { h: 'What this demo stores', p: 'Your cart, wishlist, completed demo orders, recent searches, saved addresses, and profile preferences are stored locally in browser storage so your session persists across refreshes. No personal data is sent to a third-party server.' },
      { h: 'How to clear demo data', p: 'Clear your browser site storage for this domain at any time to remove all locally saved FreshCart information.' },
      { h: 'Future backend integration', p: 'When connected to a production backend API, consent, encryption, and account deletion endpoints govern personal data handling.' },
    ],
  },
  terms: {
    eyebrow: 'The friendly small print',
    title: 'Terms & conditions',
    intro: 'FreshCart is a frontend e-commerce demonstration. No real product purchase, payment, or delivery takes place.',
    sections: [
      { h: 'Demonstration storefront', p: 'All prices, stock indicators, promo codes (FRESH150, SAVE10), and delivery slots are illustrative for storefront testing and architecture preparation.' },
      { h: 'Demo accounts & orders', p: 'Authentication and checkout flows operate locally in your browser until connected to backend APIs and payment gateways.' },
      { h: 'Acceptable use', p: 'Please do not submit sensitive passwords or real payment card numbers into this demonstration interface.' },
    ],
  },
  shipping: {
    eyebrow: 'Delivery & freshness',
    title: 'Shipping policy',
    intro: 'How local grocery slots, chilled packaging, and delivery fees work on FreshCart.',
    sections: [
      { h: 'Express & scheduled slots', p: 'Orders placed within serviceable PIN zones qualify for an estimated 45-minute express dispatch or scheduled same-day window.' },
      { h: 'Delivery fees & free shipping', p: 'Orders of ₹799 or more qualify for free local delivery. Orders below ₹799 carry a flat ₹59 delivery fee.' },
      { h: 'Temperature-controlled packing', p: 'Fresh dairy, meat, and seafood travel in insulated chilled packs separated from pantry and bakery items.' },
    ],
  },
  returns: {
    eyebrow: 'Freshness guarantee',
    title: 'Return & refund policy',
    intro: 'Our commitment if anything arrives damaged, spoiled, or missing.',
    sections: [
      { h: '24-hour freshness promise', p: 'If produce, dairy, meat, or packaged items arrive below quality standards, report the issue within 24 hours of delivery via Contact & Support.' },
      { h: 'No-hassle replacement or credit', p: 'Eligible perishable items do not require physical return pickup—once verified in production, a replacement or refund is issued promptly.' },
      { h: 'Demo notice', p: 'Because no real payments are processed in this frontend demo, refund workflows are illustrative.' },
    ],
  },
};

export function ContentPage({ type }) {
  const content = policyCopy[type] || policyCopy.faq;
  usePageMeta(content.title, content.intro);
  return (
    <PageMotion>
      <div className="shell page-top policy-page">
        <Breadcrumb items={[{ label: content.title }]} />
        <div className="simple-heading">
          <p className="eyebrow">{content.eyebrow}</p>
          <h1>{content.title}</h1>
          <p>{content.intro}</p>
        </div>
        {type === 'faq' ? (
          <FaqList />
        ) : (
          <article className="policy-copy">
            {(content.sections || []).map((section) => (
              <React.Fragment key={section.h}>
                <h2>{section.h}</h2>
                <p>{section.p}</p>
              </React.Fragment>
            ))}
          </article>
        )}
      </div>
    </PageMotion>
  );
}

export function NotFoundPage() {
  usePageMeta('Page Not Found', 'This aisle does not exist on FreshCart.');
  return (
    <PageMotion>
      <div className="shell page-top">
        <EmptyState
          icon={Search}
          title="This aisle doesn’t exist"
          copy="The page you’re looking for may have moved, or perhaps it was never on the shelf."
          actionLabel="Back to FreshCart"
          to="/"
        />
      </div>
    </PageMotion>
  );
}
