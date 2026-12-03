import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCartStore } from '../../store/useCartStore';
import { useUIStore } from '../../store/useUIStore';
import { useSecurityStore } from '../../store/useSecurityStore';
import { db, INITIAL_PRODUCTS } from '../../db';
import type { Product } from '../../types';
import {
  AlertTriangle,
  Cookie,
  CupSoda,
  Home,
  LayoutGrid,
  Milk,
  Package,
  PackageX,
  Plus,
  RotateCcw,
  ShoppingBasket,
  Sparkles,
} from 'lucide-react';
import { OutOfStockModal } from '../modals/OutOfStockModal';

function getCategoryIcon(category: string) {
  switch (category) {
    case 'all':
      return LayoutGrid;
    case 'Groceries & Staples':
      return ShoppingBasket;
    case 'Dairy & Bakery':
      return Milk;
    case 'Snacks & Biscuits':
      return Cookie;
    case 'Tea & Cold Drinks':
      return CupSoda;
    case 'Personal Care':
      return Sparkles;
    case 'Household & Cleaning':
      return Home;
    default:
      return Package;
  }
}

export const ProductCatalog: React.FC = () => {
  const [currentCategory, setCurrentCategory] = useState<string>('all');
  const [stockStatusFilter, setStockStatusFilter] = useState<'all' | 'in-stock' | 'low-stock' | 'out-of-stock'>('all');
  const [outOfStockProduct, setOutOfStockProduct] = useState<Product | null>(null);
  const [showOutOfStockModal, setShowOutOfStockModal] = useState(false);

  const { addToCart, cart } = useCartStore();
  const { globalSearch, setGlobalSearch, setVariationModalOpen, setSelectedProductForVariation } = useUIStore();
  const { requestPinAuthorization } = useSecurityStore();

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
      categories: ['all', ...Array.from(counts.keys())],
      categoryCounts: counts,
    };
  }, [products]);

  // Ensure active category resets cleanly if the catalog updates
  const activeCategory = categories.includes(currentCategory) ? currentCategory : 'all';

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory = activeCategory === 'all' || product.category === activeCategory;
      const matchesSearch = !globalSearch || 
        product.name.toLowerCase().includes(globalSearch.toLowerCase()) ||
        (product.sku && product.sku.toLowerCase().includes(globalSearch.toLowerCase()));
      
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

      return matchesCategory && matchesSearch && matchesStockFilter;
    });
  }, [products, activeCategory, globalSearch, stockStatusFilter]);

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

  const hasActiveFilters = activeCategory !== 'all' || stockStatusFilter !== 'all' || globalSearch.trim() !== '';

  return (
    <div className="lg:col-span-7 flex flex-col gap-4 select-none">
      {/* Unified Store Departments & Stock Filter Toolbar (No horizontal slider) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-4 space-y-3.5">
        {/* Top Row: Department Title + Stock Health Segmented Control */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-teal-50 text-[#3FA9A8] flex items-center justify-center border border-teal-100 shrink-0">
              <LayoutGrid className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-slate-800 tracking-tight">Store Departments</h3>
                <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                  {filteredProducts.length} of {products.length} items
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
                Filter inventory by super store aisle or stock level
              </p>
            </div>
          </div>

          {/* Segmented Stock Status Filter */}
          <div className="flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/60 text-[11px]">
            <button
              type="button"
              onClick={() => setStockStatusFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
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
              className={`px-2.5 py-1 rounded-lg font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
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
              className={`px-2.5 py-1 rounded-lg font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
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
              className={`px-2.5 py-1 rounded-lg font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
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

        {/* Subtle Divider */}
        <div className="border-t border-slate-100" />

        {/* Wrapped Department Filter Grid (No Slider / No Clipped Categories) */}
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const isActive = activeCategory === cat;
            const label = cat === 'all' ? 'All Items' : cat;
            const count = cat === 'all' ? products.length : (categoryCounts.get(cat) || 0);
            const IconComponent = getCategoryIcon(cat);

            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCurrentCategory(cat)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#3FA9A8] text-white shadow-sm ring-1 ring-[#3FA9A8]'
                    : 'bg-slate-50/90 text-slate-700 hover:bg-teal-50/70 hover:text-[#2D8281] border border-slate-200/80 hover:border-teal-200'
                }`}
              >
                <IconComponent className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-[#3FA9A8]'}`} />
                <span>{label}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 leading-none rounded-md ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-500 border border-slate-200/70'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setCurrentCategory('all');
                setStockStatusFilter('all');
                setGlobalSearch('');
              }}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              title="Clear all active filters"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Product Catalog Grid */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 mb-3">
            <Package className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">No matching products found</h4>
          <p className="text-xs text-slate-500 mt-1 max-w-xs">
            No inventory items match the selected department or stock filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setCurrentCategory('all');
              setStockStatusFilter('all');
              setGlobalSearch('');
            }}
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
                <span className={`transition-transform duration-200 ${isOutOfStock ? 'grayscale opacity-60' : 'group-hover:scale-110'}`}>
                  {item.icon}
                </span>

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
