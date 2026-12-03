import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCartStore } from '../../store/useCartStore';
import { useUIStore } from '../../store/useUIStore';
import { useSecurityStore } from '../../store/useSecurityStore';
import { db, INITIAL_PRODUCTS } from '../../db';
import type { Product } from '../../types';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Cookie,
  CupSoda,
  Home,
  LayoutGrid,
  Milk,
  Package,
  PackageX,
  Plus,
  RotateCcw,
  Search,
  ShoppingBasket,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { OutOfStockModal } from '../modals/OutOfStockModal';
import { ProductThumbnail } from '../common/ProductThumbnail';

const CATEGORY_VISITS_STORAGE_KEY = 'dinepos_category_visits_v1';
const MAX_MOST_VISITED = 4;

interface CategoryVisitStat {
  count: number;
  lastVisited: number;
}

type CategoryVisitMap = Record<string, CategoryVisitStat>;

function loadCategoryVisitStats(): CategoryVisitMap {
  try {
    const raw = localStorage.getItem(CATEGORY_VISITS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as CategoryVisitMap;
    }
  } catch {
    // Ignore malformed localStorage data
  }
  return {};
}

function saveCategoryVisitStats(stats: CategoryVisitMap): void {
  try {
    localStorage.setItem(CATEGORY_VISITS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Hybrid Frequency + Exponential Recency Decay scoring algorithm.
 * Categories with more visits and more recent activity rank higher.
 */
function computeCategoryScore(stat: CategoryVisitStat, referenceNow: number): number {
  const ageHours = Math.max(0, (referenceNow - stat.lastVisited) / (1000 * 60 * 60));
  const recencyWeight = Math.exp(-ageHours / 48); // 48-hour decay window
  return stat.count * (1 + recencyWeight);
}

const CategoryIcon: React.FC<{ category: string; className?: string }> = ({ category, className }) => {
  switch (category) {
    case 'all':
      return <LayoutGrid className={className} />;
    case 'Groceries & Staples':
      return <ShoppingBasket className={className} />;
    case 'Dairy & Bakery':
      return <Milk className={className} />;
    case 'Snacks & Biscuits':
      return <Cookie className={className} />;
    case 'Tea & Cold Drinks':
      return <CupSoda className={className} />;
    case 'Personal Care':
      return <Sparkles className={className} />;
    case 'Household & Cleaning':
      return <Home className={className} />;
    default:
      return <Package className={className} />;
  }
};

export const ProductCatalog: React.FC = () => {
  const [currentCategory, setCurrentCategory] = useState<string>('all');
  const [stockStatusFilter, setStockStatusFilter] = useState<'all' | 'in-stock' | 'low-stock' | 'out-of-stock'>('all');
  const [categoryItemSearch, setCategoryItemSearch] = useState<string>('');
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const [dropdownCategoryQuery, setDropdownCategoryQuery] = useState<string>('');
  const [visitStats, setVisitStats] = useState<CategoryVisitMap>(() => loadCategoryVisitStats());
  const [rankingTimestamp, setRankingTimestamp] = useState<number>(() => Date.now());

  const [outOfStockProduct, setOutOfStockProduct] = useState<Product | null>(null);
  const [showOutOfStockModal, setShowOutOfStockModal] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const dropdownSearchInputRef = useRef<HTMLInputElement>(null);

  const { addToCart, cart } = useCartStore();
  const { globalSearch, setGlobalSearch, setVariationModalOpen, setSelectedProductForVariation } = useUIStore();
  const { requestPinAuthorization } = useSecurityStore();

  // Close dropdown on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Auto-focus category search input when dropdown opens
  useEffect(() => {
    if (isDropdownOpen) {
      const timer = setTimeout(() => {
        dropdownSearchInputRef.current?.focus();
      }, 20);
      return () => clearTimeout(timer);
    }
  }, [isDropdownOpen]);

  // Reactive live products from IndexedDB
  const liveProducts = useLiveQuery(() => db.products.toArray(), []) || [];
  const products = liveProducts.length > 0 ? liveProducts : INITIAL_PRODUCTS;

  // Inventory Stock Counts
  const stockCounts = useMemo(() => {
    let low = 0;
    let out = 0;
    for (const p of products) {
      const s = p.stock ?? 0;
      if (!p.isAvailable || s <= 0) {
        out++;
      } else if (s <= (p.lowStockThreshold ?? 10)) {
        low++;
      }
    }
    return { low, out, total: products.length };
  }, [products]);

  // Extract unique categories with SKU counts
  const { categories, categoryCounts } = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((p) => {
      if (p.category) {
        counts.set(p.category, (counts.get(p.category) || 0) + 1);
      }
    });
    return {
      categories: Array.from(counts.keys()).sort((a, b) => a.localeCompare(b)),
      categoryCounts: counts,
    };
  }, [products]);

  // Ensure active category resets cleanly if the catalog updates
  const activeCategory = currentCategory === 'all' || categories.includes(currentCategory) ? currentCategory : 'all';

  // Most-Visited Algorithm: Only return top visited categories (score > 0), otherwise empty
  const mostVisitedCategories = useMemo(() => {
    const scored = categories
      .map((cat) => {
        const stat = visitStats[cat];
        if (!stat || stat.count <= 0) return null;
        return {
          cat,
          count: stat.count,
          score: computeCategoryScore(stat, rankingTimestamp),
        };
      })
      .filter((entry): entry is { cat: string; count: number; score: number } => entry !== null);

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, MAX_MOST_VISITED);
  }, [categories, visitStats, rankingTimestamp]);

  // Dropdown categories filtered by category search query, with visited ones prioritized
  const dropdownFilteredCategories = useMemo(() => {
    const q = dropdownCategoryQuery.trim().toLowerCase();
    const filtered = q
      ? categories.filter((cat) => cat.toLowerCase().includes(q))
      : [...categories];

    filtered.sort((a, b) => {
      const statA = visitStats[a];
      const statB = visitStats[b];
      const scoreA = statA && statA.count > 0 ? computeCategoryScore(statA, rankingTimestamp) : 0;
      const scoreB = statB && statB.count > 0 ? computeCategoryScore(statB, rankingTimestamp) : 0;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.localeCompare(b);
    });

    return filtered;
  }, [categories, dropdownCategoryQuery, visitStats, rankingTimestamp]);

  // Record visit & switch category
  const handleSelectCategory = (cat: string) => {
    setCurrentCategory(cat);
    setIsDropdownOpen(false);
    setDropdownCategoryQuery('');

    if (cat !== 'all') {
      const now = Date.now();
      setRankingTimestamp(now);
      setVisitStats((prev) => {
        const currentStat = prev[cat];
        const next: CategoryVisitMap = {
          ...prev,
          [cat]: {
            count: (currentStat?.count || 0) + 1,
            lastVisited: now,
          },
        };
        saveCategoryVisitStats(next);
        return next;
      });
    }
  };

  const handleClearVisitHistory = () => {
    setVisitStats({});
    saveCategoryVisitStats({});
  };

  // Filtered Products (Category + Scoped Category Search + Global Search + Stock Filter)
  const filteredProducts = useMemo(() => {
    const scopedQ = categoryItemSearch.trim().toLowerCase();
    const globalQ = globalSearch.trim().toLowerCase();

    return products.filter((product) => {
      const matchesCategory = activeCategory === 'all' || product.category === activeCategory;
      const matchesScopedSearch =
        !scopedQ ||
        product.name.toLowerCase().includes(scopedQ) ||
        (product.sku && product.sku.toLowerCase().includes(scopedQ));
      const matchesGlobalSearch =
        !globalQ ||
        product.name.toLowerCase().includes(globalQ) ||
        (product.sku && product.sku.toLowerCase().includes(globalQ));

      const stock = product.stock ?? 0;
      const isOut = !product.isAvailable || stock <= 0;
      const isLow = !isOut && stock <= (product.lowStockThreshold ?? 10);

      let matchesStockFilter = true;
      if (stockStatusFilter === 'in-stock') {
        matchesStockFilter = !isOut && !isLow;
      } else if (stockStatusFilter === 'low-stock') {
        matchesStockFilter = isLow;
      } else if (stockStatusFilter === 'out-of-stock') {
        matchesStockFilter = isOut;
      }

      return matchesCategory && matchesScopedSearch && matchesGlobalSearch && matchesStockFilter;
    });
  }, [products, activeCategory, categoryItemSearch, globalSearch, stockStatusFilter]);

  const handleProductClick = (item: Product) => {
    const stock = item.stock ?? 0;
    const cartItem = cart.find((c) => c.productId === item.id);
    const inCartQty = cartItem?.qty || 0;

    // Check if completely out of stock or reaching maximum stock
    if (!item.isAvailable || stock <= 0 || inCartQty >= stock) {
      setOutOfStockProduct(item);
      setShowOutOfStockModal(true);
      return;
    }

    if (item.isMultiSize || (item.variations && item.variations.length > 0)) {
      setSelectedProductForVariation(item);
      setVariationModalOpen(true);
    } else {
      addToCart(item, undefined, stock);
    }
  };

  const handleSupervisorOverride = (product: Product) => {
    requestPinAuthorization(`Authorize Selling Depleted "${product.name}"`, () => {
      addToCart(product, undefined, undefined, true);
    });
  };

  const handleResetAllFilters = () => {
    setCurrentCategory('all');
    setStockStatusFilter('all');
    setCategoryItemSearch('');
    setGlobalSearch('');
  };

  const hasActiveFilters =
    activeCategory !== 'all' ||
    stockStatusFilter !== 'all' ||
    categoryItemSearch.trim() !== '' ||
    globalSearch.trim() !== '';

  const activeCategoryCount =
    activeCategory === 'all' ? products.length : (categoryCounts.get(activeCategory) || 0);

  return (
    <div className="lg:col-span-7 flex flex-col gap-4 select-none">
      {/* Unified Searchable Dropdown + Scoped Category Search + Most Visited Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-3.5 space-y-3">
        {/* Row 1: Category Dropdown (dd menu) + Category Item Search + Stock Segmented Filter */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Searchable Category Dropdown Menu */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              aria-expanded={isDropdownOpen}
              aria-haspopup="listbox"
              className={`inline-flex items-center justify-between gap-2.5 min-w-[205px] px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                isDropdownOpen || activeCategory !== 'all'
                  ? 'bg-teal-50/70 border-[#3FA9A8] text-slate-900 shadow-2xs'
                  : 'bg-slate-50/90 border-slate-200/90 text-slate-700 hover:bg-white hover:border-slate-300'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <CategoryIcon category={activeCategory} className="w-4 h-4 text-[#3FA9A8] shrink-0" />
                <span className="truncate">
                  {activeCategory === 'all' ? 'All Categories' : activeCategory}
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-white text-slate-600 border border-slate-200/80 shrink-0">
                  {activeCategoryCount}
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                  isDropdownOpen ? 'rotate-180 text-[#3FA9A8]' : ''
                }`}
              />
            </button>

            {/* Dropdown Popover with Internal Category Search */}
            {isDropdownOpen && (
              <div
                role="listbox"
                className="absolute left-0 top-full mt-2 w-72 sm:w-80 bg-white rounded-2xl shadow-xl border border-slate-200/90 p-2.5 z-40 space-y-2"
              >
                {/* Search Specific Category Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={dropdownSearchInputRef}
                    type="text"
                    value={dropdownCategoryQuery}
                    onChange={(e) => setDropdownCategoryQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && dropdownFilteredCategories.length > 0) {
                        e.preventDefault();
                        handleSelectCategory(dropdownFilteredCategories[0]);
                      }
                    }}
                    placeholder="Search category / department..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-8 py-1.5 text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#3FA9A8] focus:border-[#3FA9A8] focus:bg-white"
                  />
                  {dropdownCategoryQuery && (
                    <button
                      type="button"
                      onClick={() => setDropdownCategoryQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Clear category search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* All Categories Option */}
                <div className="border-b border-slate-100 pb-1.5">
                  <button
                    type="button"
                    onClick={() => handleSelectCategory('all')}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      activeCategory === 'all'
                        ? 'bg-[#3FA9A8] text-white'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <LayoutGrid className={`w-3.5 h-3.5 ${activeCategory === 'all' ? 'text-white' : 'text-[#3FA9A8]'}`} />
                      <span>All Categories</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                          activeCategory === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {products.length}
                      </span>
                      {activeCategory === 'all' && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                </div>

                {/* Scrollable Filtered Category List */}
                <div className="max-h-60 overflow-y-auto space-y-0.5 pr-0.5">
                  {dropdownFilteredCategories.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      No categories match &ldquo;{dropdownCategoryQuery}&rdquo;
                    </div>
                  ) : (
                    dropdownFilteredCategories.map((cat) => {
                      const isSelected = activeCategory === cat;
                      const count = categoryCounts.get(cat) || 0;
                      const visits = visitStats[cat]?.count || 0;

                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleSelectCategory(cat)}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-teal-50 text-[#267877] font-semibold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <CategoryIcon category={cat} className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#3FA9A8]' : 'text-slate-400'}`} />
                            <span className="truncate">{cat}</span>
                            {visits > 0 && (
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/70 shrink-0">
                                {visits}x
                              </span>
                            )}
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500">
                              {count}
                            </span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-[#3FA9A8]" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Scoped Product Search Area for the Selected Category */}
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={categoryItemSearch}
              onChange={(e) => setCategoryItemSearch(e.target.value)}
              placeholder={
                activeCategory === 'all'
                  ? 'Search products or barcode SKU...'
                  : `Search in ${activeCategory}...`
              }
              className="w-full bg-slate-50/90 border border-slate-200/90 rounded-xl pl-8 pr-8 py-2 text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#3FA9A8] focus:border-[#3FA9A8] focus:bg-white transition-all"
            />
            {categoryItemSearch && (
              <button
                type="button"
                onClick={() => setCategoryItemSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Clear item search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Segmented Stock Status Filter + Result Count */}
          <div className="flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/60 text-[11px]">
            <button
              type="button"
              onClick={() => setStockStatusFilter('all')}
              className={`px-2 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                stockStatusFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              All ({stockCounts.total})
            </button>
            <button
              type="button"
              onClick={() => setStockStatusFilter('in-stock')}
              className={`px-2 py-1 rounded-lg font-medium transition-all flex items-center gap-1 cursor-pointer ${
                stockStatusFilter === 'in-stock'
                  ? 'bg-white text-emerald-700 font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-emerald-700'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>In Stock</span>
            </button>
            <button
              type="button"
              onClick={() => setStockStatusFilter('low-stock')}
              className={`px-2 py-1 rounded-lg font-medium transition-all flex items-center gap-1 cursor-pointer ${
                stockStatusFilter === 'low-stock'
                  ? 'bg-amber-500 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-amber-700'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${stockStatusFilter === 'low-stock' ? 'bg-white' : 'bg-amber-500'}`} />
              <span>Low ({stockCounts.low})</span>
            </button>
            <button
              type="button"
              onClick={() => setStockStatusFilter('out-of-stock')}
              className={`px-2 py-1 rounded-lg font-medium transition-all flex items-center gap-1 cursor-pointer ${
                stockStatusFilter === 'out-of-stock'
                  ? 'bg-rose-600 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-rose-700'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${stockStatusFilter === 'out-of-stock' ? 'bg-white' : 'bg-rose-500'}`} />
              <span>Out ({stockCounts.out})</span>
            </button>
          </div>
        </div>

        {/* Row 2: Algorithmically Ranked Most-Visited Categories (Hidden completely if none visited yet) */}
        {mostVisitedCategories.length > 0 && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 mr-0.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#3FA9A8]" />
              <span>Most Visited:</span>
            </span>

            {mostVisitedCategories.map(({ cat }) => {
              const isActive = activeCategory === cat;
              const itemCount = categoryCounts.get(cat) || 0;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    if (isActive) {
                      handleSelectCategory('all');
                    } else {
                      handleSelectCategory(cat);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#3FA9A8] text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-700 hover:bg-teal-50/70 hover:text-[#2D8281] border border-slate-200/80 hover:border-teal-200'
                  }`}
                >
                  <CategoryIcon category={cat} className={`w-3 h-3 shrink-0 ${isActive ? 'text-white' : 'text-[#3FA9A8]'}`} />
                  <span>{cat}</span>
                  <span
                    className={`text-[10px] font-bold px-1 rounded ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-500 border border-slate-200/60'
                    }`}
                  >
                    {itemCount}
                  </span>
                </button>
              );
            })}

            <div className="ml-auto flex items-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleClearVisitHistory}
                className="text-[10px] font-medium text-slate-400 hover:text-slate-600 px-1.5 py-0.5 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                title="Clear most-visited history"
              >
                Clear History
              </button>
            </div>
          </div>
        )}

        {/* Active filter bar summary when no Most Visited pills are shown yet */}
        {mostVisitedCategories.length === 0 && hasActiveFilters && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              Showing <strong className="text-slate-800">{filteredProducts.length}</strong> of {products.length} items
            </span>
            <button
              type="button"
              onClick={handleResetAllFilters}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filters</span>
            </button>
          </div>
        )}
      </div>

      {/* Product Catalog Grid */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 mb-3">
            <Package className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">No matching products found</h4>
          <p className="text-xs text-slate-500 mt-1 max-w-xs">
            No inventory items match the selected category, search term, or stock filter.
          </p>
          <button
            type="button"
            onClick={handleResetAllFilters}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3FA9A8] hover:bg-[#349695] text-white text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Show All Store Items</span>
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5" id="productGrid">
        {filteredProducts.map((item: Product) => {
          const stock = item.stock ?? 0;
          const isOutOfStock = !item.isAvailable || stock <= 0;
          const isLowStock = !isOutOfStock && stock <= (item.lowStockThreshold ?? 10);
          const cartItem = cart.find((c) => c.productId === item.id);
          const inCartQty = cartItem?.qty || 0;
          const isCartAtStockLimit = inCartQty >= stock && stock > 0;

          return (
            <div
              key={item.id}
              onClick={() => handleProductClick(item)}
              className={`bg-white rounded-2xl p-3 border transition-all flex flex-col justify-between group relative overflow-hidden ${
                isOutOfStock
                  ? 'border-rose-200 bg-rose-50/20 hover:border-rose-300 cursor-pointer'
                  : isCartAtStockLimit
                  ? 'border-amber-200 bg-amber-50/10 hover:border-amber-300 cursor-pointer'
                  : 'border-slate-100 shadow-2xs hover:shadow-md hover:border-teal-200 cursor-pointer active:scale-[0.99]'
              }`}
            >
              {/* Image & Stock Badge Overlay */}
              <div className="aspect-square w-full rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-4xl shadow-inner relative overflow-hidden">
                <ProductThumbnail
                  image={item.image}
                  icon={item.icon}
                  alt={item.name}
                  className={`w-full h-full transition-transform duration-200 ${isOutOfStock ? 'grayscale opacity-60' : 'group-hover:scale-105'}`}
                  imgClassName="w-full h-full object-cover"
                  iconClassName="text-4xl"
                />

                {/* In Cart Indicator */}
                {inCartQty > 0 && (
                  <span className="absolute top-2 right-2 bg-[#3FA9A8] text-white font-bold text-[10px] w-5 h-5 rounded-full flex items-center justify-center shadow-xs">
                    {inCartQty}
                  </span>
                )}

                {/* Stock Status Badge */}
                <div className="absolute bottom-1.5 left-1.5 right-1.5 flex justify-center">
                  {isOutOfStock ? (
                    <span className="w-full text-center py-0.5 bg-rose-500/95 text-white font-bold text-[9px] uppercase tracking-wider rounded-md shadow-xs flex items-center justify-center gap-1">
                      <PackageX className="w-2.5 h-2.5" />
                      Out of Stock
                    </span>
                  ) : isCartAtStockLimit ? (
                    <span className="w-full text-center py-0.5 bg-amber-500 text-white font-bold text-[9px] rounded-md shadow-xs flex items-center justify-center gap-1">
                      <AlertTriangle className="w-2.5 h-2.5" />
                      Max in Cart ({stock})
                    </span>
                  ) : isLowStock ? (
                    <span className="w-full text-center py-0.5 bg-amber-500/90 text-white font-bold text-[9px] rounded-md shadow-xs flex items-center justify-center gap-1">
                      <AlertTriangle className="w-2.5 h-2.5" />
                      Low Stock ({stock})
                    </span>
                  ) : (
                    <span className="text-[9px] font-semibold text-slate-500 bg-white/90 backdrop-blur-xs px-2 py-0.5 rounded-md border border-slate-200/60 shadow-2xs">
                      {stock} in stock
                    </span>
                  )}
                </div>
              </div>

              {/* Product Info */}
              <div className="mt-2.5">
                <h4 className="text-xs font-semibold text-slate-900 truncate" title={item.name}>
                  {item.name}
                </h4>
                
                <div className="flex items-center justify-between mt-1">
                  <span className="text-xs font-bold text-slate-900">
                    Rs. {item.price.toLocaleString()}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleProductClick(item);
                    }}
                    className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors shadow-2xs ${
                      isOutOfStock
                        ? 'bg-rose-100 hover:bg-rose-200 text-rose-700 cursor-pointer'
                        : isCartAtStockLimit
                        ? 'bg-amber-100 hover:bg-amber-200 text-amber-700 cursor-pointer'
                        : 'bg-[#3FA9A8] hover:bg-[#349695] text-white cursor-pointer active:scale-95'
                    }`}
                    title={isOutOfStock ? 'Item is out of stock (Click for details)' : 'Add to sale'}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Out of Stock & Inventory Lock Modal */}
      <OutOfStockModal
        product={outOfStockProduct}
        isOpen={showOutOfStockModal}
        onClose={() => {
          setShowOutOfStockModal(false);
          setOutOfStockProduct(null);
        }}
        requestedQty={(cart.find(c => c.productId === outOfStockProduct?.id)?.qty || 0) + 1}
        onSupervisorOverride={
          outOfStockProduct ? () => handleSupervisorOverride(outOfStockProduct) : undefined
        }
      />
    </div>
  );
};
