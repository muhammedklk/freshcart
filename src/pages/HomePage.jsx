import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, BadgeCheck, ChevronRight, Clock3, HeartHandshake, Leaf, ShieldCheck, Sparkles, Truck, WalletCards } from 'lucide-react';
import { Link } from 'react-router-dom';
import heroImage from '../assets/hero-freshcart.jpg';
import { ProductGrid, ProductSkeletons } from '../components/ProductCard';
import { PageMotion, ProductImage, SearchInput, SectionHead } from '../components/UI';
import { useStore } from '../context/StoreContext';
import { usePageMeta } from '../hooks/usePageMeta';

const iconMap = {
  Apple: Leaf,
  Carrot: Leaf,
  Milk: Sparkles,
  Croissant: Sparkles,
  Beef: BadgeCheck,
  Fish: BadgeCheck,
  Popcorn: Sparkles,
  Coffee: Sparkles,
};

export function HomePage() {
  const reduce = useReducedMotion();
  const { catalogProducts, catalogCategories, catalogBanners, storeConfig, catalogLoading, recentlyViewed, getProductById } = useStore();

  const liveProducts = catalogProducts;
  const categories = catalogCategories;
  const heroBanner = useMemo(() => {
    if (!catalogBanners?.length) return null;
    return catalogBanners.find((b) => b.placement === 'hero' && b.active !== false) || catalogBanners[0];
  }, [catalogBanners]);

  const featured = useMemo(() => liveProducts.filter((p) => p.featured).slice(0, 8), [liveProducts]);
  const best = useMemo(() => liveProducts.filter((p) => p.bestseller).slice(0, 8), [liveProducts]);
  const newArrivals = useMemo(() => liveProducts.filter((p) => p.isNew).slice(0, 4), [liveProducts]);
  const trending = useMemo(() => liveProducts.filter((p) => p.trending).slice(0, 4), [liveProducts]);
  const specialOffers = useMemo(() => liveProducts.filter((p) => p.originalPrice).slice(0, 4), [liveProducts]);
  const recommended = useMemo(() => liveProducts.filter((p) => p.rating >= 4.7).slice(0, 8), [liveProducts]);

  const recentProducts = recentlyViewed
    .map(getProductById)
    .filter(Boolean)
    .slice(0, 4);

  usePageMeta(
    'FreshCart — Good food. Good mood.',
    'Shop farm-fresh fruits, vegetables, dairy, bakery, meat, seafood, snacks, and beverages with 45-minute delivery.',
  );

  return (
    <PageMotion>
      <section className="hero shell">
        <div className="hero__copy">
          <motion.p initial={reduce ? false : { opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="hero-kicker">
            <Sparkles size={16} />
            {heroBanner?.eyebrow || 'A thoughtfully fresh way to shop'}
          </motion.p>
          <motion.h1 initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
            {heroBanner?.title || 'Good food.'}<br /><i>{heroBanner?.italicTitle || 'Good mood.'}</i>
          </motion.h1>
          <motion.p initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="hero__lead">
            {heroBanner?.description || heroBanner?.copy || 'Farm-fresh favourites, everyday essentials, and little moments of joy—delivered on your schedule.'}
          </motion.p>
          <div className="hero-search">
            <SearchInput />
          </div>
          <motion.div initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }} className="hero__actions">
            <Link className="btn-primary" to={heroBanner?.link || heroBanner?.ctaTo || '/shop'}>
              {heroBanner?.ctaLabel || 'Shop fresh groceries'} <ArrowRight size={17} />
            </Link>
            <Link className="text-button" to="/about">
              Meet FreshCart <ChevronRight size={16} />
            </Link>
          </motion.div>
          <div className="hero-proof">
            <span><b>{storeConfig?.expressEtaMinutes ?? 45} min</b>avg. delivery</span>
            <span><b>4.8/5</b>neighbour love</span>
          </div>
        </div>
        <div className="hero__visual">
          <img
            src={heroBanner?.image || heroImage}
            alt={heroBanner?.title || 'Fresh vegetables and groceries in a woven market basket'}
            loading="eager"
            decoding="async"
          />
          <motion.div
            className="hero-card hero-card--top"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1, y: [0, -8, 0] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
          >
            <span className="hero-card__icon"><Leaf size={19} /></span>
            <div>
              <b>Picked today</b>
              <small>From growers we know</small>
            </div>
          </motion.div>
          <motion.div
            className="hero-card hero-card--bottom"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1, y: [0, 8, 0] }}
            transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <b>₹150 off</b>
            <small>on orders above ₹499</small>
            <Link to="/cart">Use FRESH150</Link>
          </motion.div>
        </div>
      </section>

      <section className="benefits-wrap">
        <div className="shell benefits">
          {[
            { icon: Truck, title: 'Fast, mindful delivery', text: 'Choose a slot that works for you.' },
            { icon: BadgeCheck, title: 'Freshness you can feel', text: 'Only the good stuff makes the cut.' },
            { icon: WalletCards, title: 'Fair prices, always', text: 'Premium quality without the fuss.' },
            { icon: HeartHandshake, title: 'Packed with care', text: 'Because your groceries deserve it.' },
          ].map(({ icon: Icon, title, text }) => (
            <div className="benefit" key={title}>
              <span><Icon size={21} /></span>
              <div>
                <b>{title}</b>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="shell section-space">
        <SectionHead
          eyebrow="The good stuff starts here"
          title="Shop by category"
          copy="Beautiful ingredients for everyday rituals."
          action={<Link to="/categories" className="text-button">All categories <ArrowRight size={16} /></Link>}
        />
        <div className="category-grid">
          {categories.map((category, index) => {
            const Icon = iconMap[category.icon] || Leaf;
            return (
              <motion.div
                key={category.id}
                initial={reduce ? false : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.045 }}
              >
                <Link className="category-card" to={`/category/${category.id}`}>
                  <ProductImage src={category.image} alt={category.name} />
                  <span className="category-card__shade" />
                  <span className="category-card__icon"><Icon size={18} /></span>
                  <span className="category-card__text">
                    <b>{category.name}</b>
                    <small>{category.description}</small>
                  </span>
                  <span className="category-card__arrow"><ArrowRight size={16} /></span>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </section>

      <section className="shell section-space">
        <SectionHead
          eyebrow="On everyone’s list"
          title="Featured for today"
          copy="A few fresh favourites we think you’ll love."
          action={<Link to="/shop?featured=true" className="text-button">Shop all <ArrowRight size={16} /></Link>}
        />
        {catalogLoading && featured.length === 0 ? <ProductSkeletons count={4} /> : <ProductGrid products={featured} />}
      </section>

      <section className="shell promo-strip">
        <div className="promo-strip__copy">
          <p className="eyebrow">Your weekly little win</p>
          <h2>Bring home a <i>better basket.</i></h2>
          <p>Save more on the things you reach for most. Use code FRESH150 on orders ₹499+ or SAVE10 on orders ₹299+.</p>
          <Link to="/shop?sort=discount" className="btn-dark">See weekly offers <ArrowRight size={17} /></Link>
        </div>
        <div className="promo-strip__art">
          <ProductImage src={categories[1]?.image || categories[0]?.image || heroImage} alt="Fresh vegetables for weekly offers" />
          <span>up to</span>
          <b>30<small>%</small></b>
          <em>off</em>
        </div>
      </section>

      {specialOffers.length > 0 && (
        <section className="shell section-space">
          <SectionHead
            eyebrow="Special savings"
            title="Today’s offers & discounts"
            copy="Hand-picked seasonal savings ready for your basket."
            action={<Link to="/shop?sort=discount" className="text-button">All offers <ArrowRight size={16} /></Link>}
          />
          <ProductGrid products={specialOffers} />
        </section>
      )}

      <section className="section-pale">
        <div className="shell section-space">
          <SectionHead
            eyebrow="Worth coming back for"
            title="Weekly best sellers"
            copy="Fresh picks that have found their way into thousands of baskets."
            action={<Link to="/shop?sort=popular" className="text-button">View all <ArrowRight size={16} /></Link>}
          />
          <ProductGrid products={best} />
        </div>
      </section>

      <section className="shell section-space">
        <SectionHead
          eyebrow="Just landed"
          title="New arrivals"
          copy="Fresh additions stocked on our shelves this week."
          action={<Link to="/shop?sort=newest" className="text-button">See newest <ArrowRight size={16} /></Link>}
        />
        <ProductGrid products={newArrivals} />
      </section>

      <section className="shell fresh-deals">
        <div className="fresh-deals__image">
          <ProductImage src={categories[0]?.image || heroImage} alt="Colourful fresh fruit" />
          <span>JUST<br />IN</span>
        </div>
        <div className="fresh-deals__content">
          <p className="eyebrow">A good deal is always in season</p>
          <h2>Fresh deals,<br /><i>no fuss.</i></h2>
          <p>Meet the bright, just-arrived groceries that make everyday cooking a little more exciting.</p>
          <div className="deal-list">
            <div><Clock3 size={20} /><span><b>New drops daily</b><small>Find something new to love.</small></span></div>
            <div><ShieldCheck size={20} /><span><b>Freshness promise</b><small>Not perfect? We’ll make it right.</small></span></div>
          </div>
          <Link to="/shop?sort=discount" className="text-button">Discover fresh finds <ArrowRight size={17} /></Link>
        </div>
      </section>

      <section className="section-pale">
        <div className="shell section-space">
          <SectionHead
            eyebrow="Popular picks"
            title="Trending this week"
            copy="Most loved staples neighbours are adding right now."
            action={<Link to="/shop?sort=popular" className="text-button">Shop trending <ArrowRight size={16} /></Link>}
          />
          <ProductGrid products={trending} />
        </div>
      </section>

      <section className="shell section-space">
        <SectionHead
          eyebrow="Picked for your next meal"
          title="You may also like"
          copy="Made for your table, chosen with care."
          action={<Link to="/shop" className="text-button">Explore the shop <ArrowRight size={16} /></Link>}
        />
        <ProductGrid products={recommended} />
      </section>

      {recentProducts.length > 0 && (
        <section className="section-pale">
          <div className="shell section-space">
            <SectionHead
              eyebrow="Pick up where you left off"
              title="Recently viewed"
              copy="Items you checked out earlier."
              action={<Link to="/shop" className="text-button">Continue shopping <ArrowRight size={16} /></Link>}
            />
            <ProductGrid products={recentProducts} />
          </div>
        </section>
      )}
    </PageMotion>
  );
}
