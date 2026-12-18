"use client";

import Hero from "@/components/Hero";
import ProductCard from "@/components/ProductCard";
import Footer from "@/components/Footer";
import ProcessSection from "@/components/ProcessSection";
import Link from 'next/link';
import { ChevronDown, LayoutGrid, List, MapPin, MessagesSquare, SlidersHorizontal } from 'lucide-react';
import React, { useState, useEffect, useRef } from 'react';
import { Product } from '@/lib/types';
import { PRODUCT_FILTERS } from '@/lib/constants';
import { GHANA_REGIONS } from '@/lib/ghana-regions';
import { AreaSuggest } from '@/components/AreaSuggest';
import { readCookie, writeOrClearCookie } from '@/lib/site-cookies';
import { useProductCategories } from '@/hooks/useProductCategories';
import { restoreMarketplaceScrollIfNeeded, peekPendingMarketplaceScroll, getHomeMarketplaceFilters, saveHomeMarketplaceFilters } from '@/lib/marketplace-return';
import { shareVendorWhatsappLead } from '@/lib/whatsapp-clicks';

const HOME_PAGE_SIZE = 12;

/** User chose "latest uploads" without the one-day new-arrival window. */
const HOME_LATEST_ALL = '__latest__';

function resolveHomeShelfFilter(filt: string, cat: string, region: string): string {
  if (filt === HOME_LATEST_ALL) return '';
  if (filt) return filt;
  return '';
}

function homeShelfFilterForUi(filt: string, cat: string, region: string): string {
  if (filt === HOME_LATEST_ALL) return '';
  return resolveHomeShelfFilter(filt, cat, region);
}

export default function Home() {
  const { categories: PRODUCT_CATEGORIES } = useProductCategories({ includeAll: true });
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState('All Product');
  const [activeFilter, setActiveFilter] = useState('');
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [activeRegion, setActiveRegion] = useState('');
  const [activeCity, setActiveCity] = useState('');
  const [activeArea, setActiveArea] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const restoredFiltersRef = useRef(false);

  // Remember grid or list on this device.
  useEffect(() => {
    try {
      if (localStorage.getItem('fla_home_view') === 'list') setViewMode('list');
    } catch {
      // ignore
    }
  }, []);

  const chooseViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      localStorage.setItem('fla_home_view', mode);
    } catch {
      // ignore
    }
  };
  const skipPlaceCookieWrite = useRef(true);

  // Restore the last city and area, including a cleared search.
  // A trip back from a product uses that saved shelf, empty fields included.
  useEffect(() => {
    if (restoredFiltersRef.current) return;
    restoredFiltersRef.current = true;
    const pending = peekPendingMarketplaceScroll();
    const saved = pending?.homeLoadedCount ? getHomeMarketplaceFilters() : null;
    if (saved) {
      setActiveCategory(saved.category);
      setActiveFilter(saved.filter);
      setActiveRegion(saved.region);
      setActiveCity(saved.city || '');
      setActiveArea(saved.area || '');
      writeOrClearCookie('fla_city', saved.city || '');
      writeOrClearCookie('fla_area', saved.area || '');
      return;
    }
    const savedCity = readCookie('fla_city');
    const savedArea = readCookie('fla_area');
    if (savedCity) setActiveCity(savedCity);
    if (savedArea) setActiveArea(savedArea);
  }, []);

  // Persist filter state so it survives a round-trip through a product page.
  // Skip the first write so the empty starting state does not erase a saved place.
  useEffect(() => {
    saveHomeMarketplaceFilters({
      region: activeRegion,
      category: activeCategory,
      filter: activeFilter,
      city: activeCity,
      area: activeArea,
    });
    if (skipPlaceCookieWrite.current) {
      skipPlaceCookieWrite.current = false;
      return;
    }
    writeOrClearCookie('fla_city', activeCity);
    writeOrClearCookie('fla_area', activeArea);
  }, [activeRegion, activeCategory, activeFilter, activeCity, activeArea]);

  const buildProductsUrl = (cat: string, filt: string, region: string, pageNum: number, area = '', city = '') => {
    const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
    let url = `${api}/products?page=${pageNum}&limit=${HOME_PAGE_SIZE}`;
    if (cat !== 'All Product') url += `&category=${encodeURIComponent(cat)}`;
    const effectiveFilter = resolveHomeShelfFilter(filt, cat, region);
    if (effectiveFilter) url += `&filter=${encodeURIComponent(effectiveFilter)}`;
    if (region) url += `&region=${encodeURIComponent(region)}`;
    if (city) url += `&city=${encodeURIComponent(city)}`;
    if (area) url += `&area=${encodeURIComponent(area)}`;
    if (!effectiveFilter) url += '&sort=latest';
    return url;
  };

  const fetchLatestProducts = async (cat: string, filt: string, region: string, area = '', city = '') => {
    setLoading(true);
    setPage(1);
    try {
      // When "New Arrival" is tapped, show only today's uploads, even if that is none.
      const res = await fetch(buildProductsUrl(cat, filt, region, 1, area, city));
      const data = res.ok ? await res.json() : null;
      const list: Product[] = Array.isArray(data) ? data : (data?.products || []);

      if (data || list.length) {
        const totalPages = Array.isArray(data) ? 1 : (data?.totalPages || 1);
        setProducts(shareVendorWhatsappLead(list));
        setHasMore(1 < totalPages);

        if (cat === 'All Product' && !region && !resolveHomeShelfFilter(filt, cat, region)) {
          const total = Array.isArray(data) ? list.length : (data?.total ?? list.length);
          setTotalCount(total);
        }
      }
      setError(null);
    } catch (err) {
      console.error('Failed to fetch products:', err);
      setError('Failed to load products. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handleShowMore = async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await fetch(buildProductsUrl(activeCategory, activeFilter, activeRegion, nextPage, activeArea, activeCity));
      if (res.ok) {
        const data = await res.json();
        const list: Product[] = Array.isArray(data) ? data : (data.products || []);
        const totalPages = Array.isArray(data) ? 1 : (data.totalPages || 1);
        setProducts((prev) => {
          const seen = new Set(prev.map((p) => p._id));
          return shareVendorWhatsappLead([...prev, ...list.filter((p) => !seen.has(p._id))]);
        });
        setPage(nextPage);
        setHasMore(nextPage < totalPages);
      }
    } catch (err) {
      console.error('Failed to load more products:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    fetchLatestProducts(activeCategory, activeFilter, activeRegion, activeArea, activeCity);
  }, [activeCategory, activeFilter, activeRegion, activeArea, activeCity]);

  useEffect(() => {
    try {
      sessionStorage.setItem('fla_home_loaded_count', String(products.length));
    } catch {
      // ignore
    }
  }, [products.length]);

  useEffect(() => {
    if (loading || loadingMore) return;
    const pending = peekPendingMarketplaceScroll();
    if (!pending?.homeLoadedCount) {
      if (products.length > 0) restoreMarketplaceScrollIfNeeded();
      return;
    }
    // Re-load enough "Show more" batches so the tapped product can exist again.
    if (products.length < pending.homeLoadedCount && hasMore) {
      handleShowMore();
      return;
    }
    if (products.length > 0) restoreMarketplaceScrollIfNeeded();
  }, [loading, loadingMore, products.length, hasMore]);

  return (
    <main className="min-h-screen bg-white">
      <Hero />

      {/* Top picks today — sits directly under Browse by category */}
      <section id="top-picks" className="w-full bg-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-12">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6 md:mb-8">
            <div>
              <h2 className="font-heading text-2xl md:text-[1.75rem] font-bold text-slate-900 tracking-tight">
                {homeShelfFilterForUi(activeFilter, activeCategory, activeRegion) ||
                  (activeCategory === 'All Product' ? 'New arrivals' : activeCategory)}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                {activeCategory === 'All Product' && !homeShelfFilterForUi(activeFilter, activeCategory, activeRegion)
                  ? 'Recently added listings from shops across Ghana'
                  : totalCount > 0
                    ? `${totalCount} products from verified vendors`
                    : 'Fresh listings from shops across Ghana'}
              </p>
              {activeRegion && (
                <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <MapPin className="w-3.5 h-3.5 text-brand-lemon" /> {activeRegion}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => chooseViewMode('grid')}
                aria-pressed={viewMode === 'grid'}
                className={`p-2.5 rounded-md transition-colors ${viewMode === 'grid' ? 'bg-brand-lemon text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-900 border border-slate-200'}`}
                aria-label="Grid view"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => chooseViewMode('list')}
                aria-pressed={viewMode === 'list'}
                className={`p-2.5 rounded-md transition-colors ${viewMode === 'list' ? 'bg-brand-lemon text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-900 border border-slate-200'}`}
                aria-label="List view"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filter bar */}
          <div className="bg-[#f7f8fa] rounded-xl border border-slate-100 p-3 md:p-4 mb-8 space-y-3">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <span className="shrink-0 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Category
              </span>
              {PRODUCT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat);
                    setActiveFilter('');
                  }}
                  className={`shrink-0 px-3.5 py-2 rounded-md text-xs font-semibold transition-all ${
                    activeCategory === cat
                      ? 'bg-brand-lemon text-slate-900 shadow-sm'
                      : 'bg-white text-slate-600 hover:bg-white border border-slate-100'
                  }`}
                >
                  {cat === 'All Product' ? 'All' : cat}
                  {cat === 'All Product' && totalCount > 0 && (
                    <span className="ml-1.5 text-[9px] opacity-70">{totalCount}</span>
                  )}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 sm:items-center border-t border-slate-200/60 pt-3">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-1">
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  Show
                </span>
                {PRODUCT_FILTERS.filter((filt) => filt === 'New Arrival').map((filt) => {
                  const shelfFilter = homeShelfFilterForUi(activeFilter, activeCategory, activeRegion);
                  const isActive = shelfFilter === filt;
                  return (
                  <button
                    key={filt}
                    type="button"
                    onClick={() => {
                      if (filt === 'New Arrival' && isActive) {
                        setActiveFilter(HOME_LATEST_ALL);
                        return;
                      }
                      setActiveFilter(activeFilter === filt ? '' : filt);
                    }}
                    className={`shrink-0 px-3 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
                      isActive
                        ? 'bg-slate-900 text-brand-lemon'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-white'
                    }`}
                  >
                    {filt}
                  </button>
                  );
                })}
                <Link
                  href="/community"
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold text-slate-500 hover:text-slate-900 hover:bg-white transition-all"
                >
                  <MessagesSquare className="w-3.5 h-3.5 text-brand-lemon" />
                  Community
                </Link>
              </div>

              <div className="relative shrink-0 sm:w-44">
                <AreaSuggest
                  value={activeCity}
                  region={activeRegion}
                  kind="city"
                  onChange={(name) => {
                    setActiveCity(name);
                  }}
                  placeholder="City"
                  inputClassName="w-full h-10 px-3 bg-white border border-slate-200 rounded-md text-xs font-semibold outline-none focus:ring-2 focus:ring-brand-lemon/20"
                />
              </div>

              <div className="relative shrink-0 sm:w-44">
                <AreaSuggest
                  value={activeArea}
                  region={activeRegion}
                  kind="area"
                  onChange={(name) => {
                    setActiveArea(name);
                  }}
                  placeholder="Area"
                  inputClassName="w-full h-10 px-3 bg-white border border-slate-200 rounded-md text-xs font-semibold outline-none focus:ring-2 focus:ring-brand-lemon/20"
                />
              </div>

              <div className="relative shrink-0 sm:w-52">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-brand-lemon pointer-events-none" />
                <select
                  value={activeRegion}
                  onChange={(e) => setActiveRegion(e.target.value)}
                  className="w-full pl-9 pr-8 py-2.5 bg-white border border-slate-200 rounded-md text-xs font-semibold appearance-none cursor-pointer focus:ring-2 focus:ring-brand-lemon/20"
                >
                  <option value="">All regions</option>
                  {GHANA_REGIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {(activeFilter || activeRegion || activeCity || activeArea || activeCategory !== 'All Product') && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter('');
                    setActiveRegion('');
                    setActiveCity('');
                    setActiveArea('');
                    setActiveCategory('All Product');
                  }}
                  className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-red-500 hover:text-red-600 px-2"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className={viewMode === 'list'
            ? 'grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4'
            : 'grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-5'}>
            {error && (
              <div className="col-span-full py-4 text-center text-red-500 bg-red-50 rounded-xl border border-red-100 font-medium">
                {error}
              </div>
            )}
            {loading ? (
              Array(8).fill(0).map((_, i) => (
                <div key={i} className={`${viewMode === 'list' ? 'h-36' : 'aspect-[4/3]'} bg-[#f7f8fa] animate-pulse rounded-xl border border-slate-100`} />
              ))
            ) : products.length > 0 ? (
              products.map((product, index) => (
                <ProductCard
                  key={product._id}
                  id={product._id}
                  name={product.name}
                  price={product.price}
                  images={product.images || ['/product-1.jpg']}
                  imageLabels={product.imageLabels}
                  sizes={product.sizes}
                  stock={product.stock}
                  vendorId={product.vendorId}
                  vendorName={product.vendorName}
                  uniqueVendorId={product.uniqueVendorId}
                  description={product.description}
                  hasSizes={product.hasSizes}
                  hasColors={product.hasColors}
                  colors={product.colors}
                  colorStock={product.colorStock}
                  sizeStock={product.sizeStock}
                  variantStock={product.variantStock}
                  duration={product.tailoringTime}
                  vendorRegion={product.region}
                  vendorArea={product.area || product.vendorLocation}
                  vendorCity={product.city}
                  trackStock={product.trackStock}
                  vendorBio={product.vendorBio}
                  vendorDocumented={product.vendorDocumented}
                  vendorTier={product.vendorTier}
                  storeSlug={product.storeSlug}
                  createdAt={product.createdAt}
                  listingMode={product.listingMode}
                  whatsappLeadAvailable={product.whatsappLeadAvailable}
                  hidePrice={product.hidePrice}
                  index={index % HOME_PAGE_SIZE}
                  layout={viewMode}
                />
              ))
            ) : (
              <div className="col-span-full py-20 text-center text-slate-400">
                {homeShelfFilterForUi(activeFilter, activeCategory, activeRegion) === 'New Arrival' ? (
                  <>
                    <p className="font-heading text-lg font-bold text-slate-900">No new arrivals today</p>
                    <p className="text-sm mt-1">Items added in the last 24 hours show here. Tap New Arrival again to see everything.</p>
                  </>
                ) : (
                  <>
                    <p className="font-heading text-lg font-bold text-slate-900">No products found</p>
                    <p className="text-sm mt-1">Try another category or region.</p>
                  </>
                )}
              </div>
            )}
          </div>

          {!loading && products.length > 0 && (
            <div className="flex flex-col items-center gap-3 mt-14">
              {hasMore ? (
                <button
                  onClick={handleShowMore}
                  disabled={loadingMore}
                  className="group flex items-center gap-3 px-12 py-3.5 bg-brand-lemon rounded-md text-sm font-semibold text-slate-900 hover:bg-slate-900 hover:text-white transition-all duration-300 shadow-sm cursor-pointer disabled:opacity-70 disabled:cursor-wait"
                >
                  {loadingMore ? 'Loading…' : 'Show more'}
                  <ChevronDown className={`w-4 h-4 transition-transform ${loadingMore ? 'animate-bounce' : 'group-hover:translate-y-0.5'}`} />
                </button>
              ) : (
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  You&rsquo;ve reached the end
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      <ProcessSection />

      <Footer />
    </main>
  );
}
