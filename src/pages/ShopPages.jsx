import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Filter, SearchX, SlidersHorizontal, X } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { slugify } from '../utils/format';
import { ProductGrid, ProductSkeletons } from '../components/ProductCard';
import { Breadcrumb, EmptyState, PageMotion, ProductImage, SearchInput, SectionHead } from '../components/UI';
import { usePageMeta } from '../hooks/usePageMeta';

const MIN_PRICE = 30;
const BASE_MAX_PRICE = 800;

const sortOptions = [
  { value: 'featured', label: 'Featured' },
  { value: 'popular', label: 'Most popular' },
  { value: 'newest', label: 'Newest arrivals' },
  { value: 'rating', label: 'Top rated' },
  { value: 'price-low', label: 'Price: low to high' },
  { value: 'price-high', label: 'Price: high to low' },
  { value: 'alpha', label: 'A to Z' },
  { value: 'discount', label: 'Best saving' },
];

export function CategoriesPage() {
  const { catalogCategories, catalogProducts } = useStore();
  usePageMeta('Shop by Category', 'Explore fresh fruits, vegetables, dairy & eggs, bakery, meat, seafood, snacks, and beverages.');
  return (
    <PageMotion>
      <div className="shell page-top">
        <Breadcrumb items={[{ label: 'Categories' }]} />
        <SectionHead
          eyebrow="Browse aisles"
          title="All grocery categories"
          copy="Hand-picked essentials organised by fresh aisle."
          action={<Link to="/shop" className="text-button">Browse all {catalogProducts.length || ''} items <ArrowRight size={16} /></Link>}
        />
        <div className="category-grid category-grid--page">
          {catalogCategories.map((category) => {
            const count = catalogProducts.filter((p) => p.category === category.id || p.category === category.slug).length || category.productCount || 0;
            return (
              <Link key={category.id} className="category-card" to={`/category/${category.id}`}>
                <ProductImage src={category.image} alt={category.name} />
                <span className="category-card__shade" />
                <span className="category-card__text">
                  <b>{category.name}</b>
                  <small>{category.description}{count > 0 ? ` · ${count} items` : ''}</small>
                </span>
                <span className="category-card__arrow"><ArrowRight size={16} /></span>
              </Link>
            );
          })}
        </div>
      </div>
    </PageMotion>
  );
}

export function ShopPage() {
  const [searchParams] = useSearchParams();
  const initialSort = searchParams.get('sort') || 'featured';
  const featuredOnly = searchParams.get('featured') === 'true';
  usePageMeta('Shop Groceries', 'Browse all fresh groceries, filter by category, brand, rating, availability, and price.');
  return (
    <ShopView
      title={featuredOnly ? 'Featured groceries' : initialSort === 'discount' ? 'Weekly offers & deals' : initialSort === 'newest' ? 'New arrivals' : 'The FreshCart shop'}
      intro="Thoughtfully sourced groceries for beautifully simple everyday meals."
      initialCategory="all"
      initialSort={initialSort}
      showBreadcrumb={false}
      featuredOnly={featuredOnly}
    />
  );
}

export function CategoryPage() {
  const { slug } = useParams();
  const { catalogCategories } = useStore();
  const category = catalogCategories.find((item) => item.id === slug || item.slug === slug);
  usePageMeta(category ? category.name : 'Shop FreshCart', category?.description || 'Explore fresh groceries by category.');
  if (!category) return <ShopView title="Shop FreshCart" initialCategory={slug || 'all'} />;
  return <ShopView title={category.name} intro={category.description} initialCategory={category.id} category={category} />;
}

export function SearchPage() {
  const [params] = useSearchParams();
  const query = params.get('q') || '';
  usePageMeta(query ? `Search: ${query}` : 'Search Groceries', 'Search FreshCart products by name, brand, or category.');
  return (
    <ShopView
      title={query ? `Results for “${query}”` : 'Search the shop'}
      intro={query ? 'The fresh things that match your search.' : 'Find the things you love.'}
      initialCategory="all"
      initialQuery={query}
      isSearch
    />
  );
}

function ShopView({ title, intro, initialCategory = 'all', initialQuery = '', initialSort = 'featured', showBreadcrumb = true, category, featuredOnly = false, isSearch = false }) {
  const navigate = useNavigate();
  const { catalogProducts, catalogCategories, catalogBrands, catalogLoading, catalogError, refreshCatalog } = useStore();
  const maxCatalogPrice = useMemo(
    () => Math.max(BASE_MAX_PRICE, ...catalogProducts.map((p) => Math.ceil((p.price || 0) / 50) * 50)),
    [catalogProducts],
  );
  const [query, setQuery] = useState(initialQuery);
  const [categoryId, setCategoryId] = useState(initialCategory);
  const [brandId, setBrandId] = useState('all');
  const [minRating, setMinRating] = useState(0);
  const [availability, setAvailability] = useState('all');
  const [maxPrice, setMaxPrice] = useState(BASE_MAX_PRICE);
  const [sort, setSort] = useState(initialSort);
  const [mobileFilters, setMobileFilters] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef(null);

  useEffect(() => {
    setMaxPrice((prev) => (prev <= BASE_MAX_PRICE && maxCatalogPrice > prev ? maxCatalogPrice : prev));
  }, [maxCatalogPrice]);

  useEffect(() => { setQuery(initialQuery); }, [initialQuery]);
  useEffect(() => { setCategoryId(initialCategory); }, [initialCategory]);
  useEffect(() => { setSort(initialSort); }, [initialSort]);

  useEffect(() => {
    if (!sortOpen && !mobileFilters) return undefined;
    const onPointerDown = (event) => {
      if (sortRef.current && !sortRef.current.contains(event.target)) {
        setSortOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSortOpen(false);
        setMobileFilters(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [sortOpen, mobileFilters]);

  const activeSortLabel = sortOptions.find((option) => option.value === sort)?.label || 'Featured';

  const baseMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalogProducts.filter((product) => {
      if (product.status !== 'active') return false;
      if (q && !`${product.name} ${product.brand} ${product.description || ''} ${product.category}`.toLowerCase().includes(q)) return false;
      if (brandId !== 'all' && (product.brandId || slugify(product.brand)) !== brandId) return false;
      if (product.price > maxPrice) return false;
      if (product.rating < minRating) return false;
      if (availability === 'in-stock' && product.stock <= 8) return false;
      if (availability === 'low-stock' && (product.stock <= 0 || product.stock > 8)) return false;
      if (featuredOnly && !product.featured) return false;
      return true;
    });
  }, [catalogProducts, query, brandId, maxPrice, minRating, availability, featuredOnly]);

  const filtered = useMemo(() => {
    let result = baseMatches.filter((product) => categoryId === 'all' || product.category === categoryId);
    if (sort === 'price-low') result = [...result].sort((a, b) => a.price - b.price);
    else if (sort === 'price-high') result = [...result].sort((a, b) => b.price - a.price);
    else if (sort === 'alpha') result = [...result].sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'rating') result = [...result].sort((a, b) => b.rating - a.rating);
    else if (sort === 'popular') result = [...result].sort((a, b) => (b.reviewCount ?? b.reviews ?? 0) - (a.reviewCount ?? a.reviews ?? 0));
    else if (sort === 'newest') result = [...result].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    else if (sort === 'discount') result = [...result].sort((a, b) => ((b.originalPrice || b.price) - b.price) - ((a.originalPrice || a.price) - a.price));
    return result;
  }, [baseMatches, categoryId, sort]);

  const availableBrands = useMemo(() => {
    const scope = catalogProducts.filter((p) => categoryId === 'all' || p.category === categoryId);
    const ids = new Set(scope.map((p) => p.brandId || slugify(p.brand)));
    if (catalogBrands.length) {
      return catalogBrands.filter((b) => ids.has(b.id) || ids.has(b.slug));
    }
    return Array.from(
      scope.reduce((acc, p) => {
        const key = p.brandId || slugify(p.brand);
        if (!acc.has(key)) acc.set(key, { id: key, name: p.brand });
        return acc;
      }, new Map()).values(),
    );
  }, [catalogProducts, catalogBrands, categoryId]);

  const selectCategory = (nextCategory) => {
    setMobileFilters(false);
    setBrandId('all');
    if (category) {
      navigate(nextCategory === 'all' ? '/shop' : `/category/${nextCategory}`);
      return;
    }
    setCategoryId(nextCategory);
  };

  const resetFilters = () => {
    setMaxPrice(maxCatalogPrice);
    setBrandId('all');
    setMinRating(0);
    setAvailability('all');
    setQuery(initialQuery);
    setSort('featured');
    setMobileFilters(false);
    if (category) {
      navigate('/shop');
    } else {
      setCategoryId('all');
    }
  };

  const activeFilterCount =
    (categoryId !== 'all' && !category ? 1 : 0) +
    (brandId !== 'all' ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    (availability !== 'all' ? 1 : 0) +
    (maxPrice < maxCatalogPrice ? 1 : 0);

  const filters = (
    <aside className={`shop-filters ${mobileFilters ? 'is-open' : ''}`} aria-label="Product filters">
      <div className="filters-head">
        <h3>Filters</h3>
        <button type="button" onClick={() => setMobileFilters(false)} aria-label="Close filters">
          <X size={19} />
        </button>
      </div>

      <div className="filter-group">
        <label>Category</label>
        <button type="button" className={categoryId === 'all' ? 'is-selected' : ''} onClick={() => selectCategory('all')}>
          All grocery
          <small>{baseMatches.length}</small>
        </button>
        {catalogCategories.map((item) => (
          <button
            type="button"
            key={item.id}
            className={categoryId === item.id ? 'is-selected' : ''}
            onClick={() => selectCategory(item.id)}
          >
            {item.name}
            <small>{baseMatches.filter((p) => p.category === item.id).length}</small>
          </button>
        ))}
      </div>

      <div className="filter-group">
        <label htmlFor="price-range">Price range</label>
        <div className="range-label">
          <span>Up to</span>
          <b>₹{maxPrice}</b>
        </div>
        <input
          id="price-range"
          type="range"
          min={MIN_PRICE}
          max={maxCatalogPrice}
          step="10"
          value={maxPrice}
          onChange={(event) => setMaxPrice(Number(event.target.value))}
        />
        <div className="range-minmax">
          <span>₹{MIN_PRICE}</span>
          <span>₹{maxCatalogPrice}</span>
        </div>
      </div>

      <div className="filter-group">
        <label htmlFor="brand-filter">Brand</label>
        <select
          id="brand-filter"
          className="filter-select"
          value={brandId}
          onChange={(event) => setBrandId(event.target.value)}
        >
          <option value="all">All brands ({availableBrands.length})</option>
          {availableBrands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-group">
        <label>Customer rating</label>
        {[
          { value: 0, label: 'All ratings' },
          { value: 4.5, label: '4.5★ & up' },
          { value: 4.7, label: '4.7★ & up' },
          { value: 4.8, label: '4.8★ & up' },
        ].map((r) => (
          <button
            type="button"
            key={r.value}
            className={minRating === r.value ? 'is-selected' : ''}
            onClick={() => setMinRating(r.value)}
          >
            {r.label}
          </button>
        ))}
      </div>

      <div className="filter-group">
        <label>Availability</label>
        {[
          { value: 'all', label: 'All items' },
          { value: 'in-stock', label: 'In stock' },
          { value: 'low-stock', label: 'Limited stock' },
        ].map((a) => (
          <button
            type="button"
            key={a.value}
            className={availability === a.value ? 'is-selected' : ''}
            onClick={() => setAvailability(a.value)}
          >
            {a.label}
          </button>
        ))}
      </div>

      <button type="button" className="clear-filters" onClick={resetFilters}>
        Clear all filters
      </button>
    </aside>
  );

  return (
    <PageMotion>
      <div className="shell page-top">
        {showBreadcrumb && <Breadcrumb items={[{ label: category?.name || (isSearch ? 'Search' : 'Shop') }]} />}
        <div className={`shop-intro ${category ? 'shop-intro--category' : ''}`}>
          {category && <ProductImage src={category.image} alt="" />}
          <div>
            <p className="eyebrow">{category ? 'Hand-picked for you' : 'Everyday goodness'}</p>
            <h1>{title}</h1>
            <p>{intro}</p>
          </div>
        </div>
        {isSearch && (
          <div className="shop-search">
            <SearchInput initial={initialQuery} onSearch={setQuery} big />
          </div>
        )}
        <div className="shop-toolbar">
          <div>
            <span>{filtered.length} {filtered.length === 1 ? 'product' : 'products'}</span>
            {query && <em>for “{query}”</em>}
          </div>
          <div className="shop-toolbar__controls">
            <button type="button" className="filter-mobile" onClick={() => setMobileFilters(true)}>
              <Filter size={17} />
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>
            <div className="sort-dropdown" ref={sortRef}>
              <button
                type="button"
                className={`sort-trigger ${sortOpen ? 'is-open' : ''}`}
                aria-expanded={sortOpen}
                aria-haspopup="listbox"
                onClick={() => setSortOpen((open) => !open)}
              >
                <SlidersHorizontal size={17} />
                <span className="sort-trigger__label">Sort by</span>
                <b>{activeSortLabel}</b>
                <ChevronDown size={15} className="sort-trigger__chevron" />
              </button>
              {sortOpen && (
                <div className="sort-menu" role="listbox" aria-label="Sort products">
                  {sortOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={sort === option.value}
                      className={`sort-menu__item ${sort === option.value ? 'is-selected' : ''}`}
                      onClick={() => {
                        setSort(option.value);
                        setSortOpen(false);
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        {mobileFilters && <button type="button" className="filters-scrim" aria-label="Close filters" onClick={() => setMobileFilters(false)} />}
        <div className="shop-layout">
          {filters}
          <div className="shop-results">
            {catalogLoading && catalogProducts.length === 0 ? (
              <ProductSkeletons count={8} />
            ) : catalogError && catalogProducts.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title="Unable to load products"
                copy={`${catalogError} If running locally, start the backend API with npm run dev:full (or check Vercel environment variables and Atlas Network Access if deployed).`}
                actionLabel="Retry loading"
                onAction={() => refreshCatalog({ force: true })}
              />
            ) : filtered.length ? (
              <ProductGrid products={filtered} />
            ) : (
              <EmptyState
                icon={SearchX}
                title="Nothing fresh turned up"
                copy="Try another search or adjust your active filters."
                actionLabel="Reset the shop"
                onAction={resetFilters}
              />
            )}
          </div>
        </div>
      </div>
    </PageMotion>
  );
}
