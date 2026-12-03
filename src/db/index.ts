import Dexie, { type Table } from 'dexie';
import type { 
  Product, 
  ProductImageRecord,
  ProductImageSource,
  Transaction, 
  ShiftRecord, 
  CashMovement, 
  ExpenseRecord, 
  StoreSettings,
  OrderBookingSheet,
  OrderBooker,
  Customer,
  CustomerLedgerEntry
} from '../types';

export class DinePosDatabase extends Dexie {
  products!: Table<Product, string>;
  productImages!: Table<ProductImageRecord, string>;
  transactions!: Table<Transaction, string>;
  shifts!: Table<ShiftRecord, string>;
  cashMovements!: Table<CashMovement, string>;
  expenses!: Table<ExpenseRecord, string>;
  bookingSheets!: Table<OrderBookingSheet, string>;
  bookers!: Table<OrderBooker, string>;
  customers!: Table<Customer, string>;
  customerLedgers!: Table<CustomerLedgerEntry, string>;
  settings!: Table<{ key: string; value: any }, string>;

  constructor() {
    super('DinePosDB');
    this.version(1).stores({
      products: 'id, name, category, price, isAvailable',
      transactions: 'id, orderNumber, timestamp, status, paymentMethod',
      shifts: 'id, openedAt, status',
      cashMovements: 'id, shiftId, timestamp',
      expenses: 'id, category, timestamp',
      settings: 'key'
    });
    this.version(2).stores({
      bookingSheets: 'id, physicalSlipNo, bookerId, status, dateTime'
    });
    this.version(3).stores({
      bookers: 'id, name, phone, area, status'
    });
    this.version(4).stores({
      customers: 'id, name, phone, area, status, currentBalance',
      customerLedgers: 'id, customerId, timestamp, type, referenceId'
    });
    this.version(5).stores({
      products: 'id, name, category, price, isAvailable, sku',
      productImages: 'id, productId, source, updatedAt'
    });
  }
}

export const db = new DinePosDatabase();

/**
 * Persists a product image directly into IndexedDB (`productImages` + `products.image`)
 * completely offline with zero external cloud dependencies.
 */
export async function saveProductImageOffline(
  productId: string,
  dataUrl: string,
  source: ProductImageSource = 'local_upload'
): Promise<ProductImageRecord> {
  const mimeMatch = /^data:([^;]+);/i.exec(dataUrl);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const sizeBytes = new Blob([dataUrl]).size;
  const record: ProductImageRecord = {
    id: `img-${productId}`,
    productId,
    dataUrl,
    mimeType,
    sizeBytes,
    source,
    updatedAt: Date.now(),
  };

  await db.transaction('rw', [db.productImages, db.products], async () => {
    await db.productImages.put(record);
    await db.products.update(productId, { image: dataUrl });
  });

  return record;
}

/**
 * Removes any offline stored image record for a product.
 */
export async function deleteProductImageOffline(productId: string): Promise<void> {
  await db.transaction('rw', [db.productImages, db.products], async () => {
    await db.productImages.where('productId').equals(productId).delete();
    await db.products.update(productId, { image: undefined });
  });
}

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'p1',
    sku: '896100100101',
    name: 'Basmati Rice Super Kernel',
    category: 'Groceries & Staples',
    portionSize: '2kg / 5kg Bag',
    price: 720,
    costPrice: 590,
    stock: 48,
    lowStockThreshold: 12,
    supplierName: 'Guard Rice & Grains Ltd',
    icon: '🌾',
    image: './products/basmati-rice.jpg',
    isAvailable: true,
    isMultiSize: true,
    variations: [
      { name: '2kg Pack', price: 720, sku: '896100100101-2K' },
      { name: '5kg Family Bag', price: 1750, sku: '896100100101-5K' }
    ],
    description: 'Aged extra-long grain super kernel basmati rice, double-sorted and sealed for pantry freshness.'
  },
  {
    id: 'p2',
    sku: '896100100102',
    name: 'Dalda Cooking Oil',
    category: 'Groceries & Staples',
    portionSize: '1L Pouch / 5L Bottle',
    price: 540,
    costPrice: 480,
    stock: 36,
    lowStockThreshold: 10,
    supplierName: 'Dalda Foods Pakistan',
    icon: '🌻',
    image: './products/cooking-oil.jpg',
    isAvailable: true,
    isMultiSize: true,
    variations: [
      { name: '1 Litre Stand Pouch', price: 540, sku: '896100100102-1L' },
      { name: '5 Litre Bottle', price: 2650, sku: '896100100102-5L' }
    ],
    description: 'Vitamin A & D fortified pure vegetable cooking oil for daily household frying and cooking.'
  },
  {
    id: 'p3',
    sku: '896100100103',
    name: 'Chakki Whole Wheat Atta (10kg)',
    category: 'Groceries & Staples',
    portionSize: '10kg Sack',
    price: 1350,
    costPrice: 1180,
    stock: 7,
    lowStockThreshold: 10,
    supplierName: 'Punjab Flour Mills',
    icon: '🥖',
    image: './products/wheat-atta.jpg',
    isAvailable: true,
    description: 'Stone-ground 100% whole wheat flour milled fresh from golden harvest wheat.'
  },
  {
    id: 'p4',
    sku: '896100200201',
    name: "Olper's Full Cream Milk (1L)",
    category: 'Dairy & Bakery',
    portionSize: '1 Litre Tetra Pak',
    price: 310,
    costPrice: 275,
    stock: 64,
    lowStockThreshold: 18,
    supplierName: 'FrieslandCampina Engro',
    icon: '🥛',
    image: './products/milk-pack.jpg',
    isAvailable: true,
    description: 'UHT treated full cream dairy milk in resealable 1-litre family carton.'
  },
  {
    id: 'p5',
    sku: '896100200202',
    name: 'Farm Fresh Eggs (12 Pack)',
    category: 'Dairy & Bakery',
    portionSize: '1 Dozen Carton',
    price: 420,
    costPrice: 360,
    stock: 28,
    lowStockThreshold: 10,
    supplierName: 'K&N Poultry Farms',
    icon: '🥚',
    image: './products/fresh-eggs.jpg',
    isAvailable: true,
    description: 'Clean, graded grade-A farm eggs packed in protective 12-count pulp tray.'
  },
  {
    id: 'p6',
    sku: '896100200203',
    name: 'Milky Sliced Bread (Large)',
    category: 'Dairy & Bakery',
    portionSize: 'Large Loaf (700g)',
    price: 190,
    costPrice: 155,
    stock: 18,
    lowStockThreshold: 8,
    supplierName: 'Dawn Bread & Bakers',
    icon: '🍞',
    image: './products/sliced-bread.jpg',
    isAvailable: true,
    description: 'Soft, fresh enriched milk bread sliced uniformly for daily breakfast and sandwiches.'
  },
  {
    id: 'p7',
    sku: '896100300301',
    name: 'Sooper Biscuits (Family Pack)',
    category: 'Snacks & Biscuits',
    portionSize: 'Family Box',
    price: 180,
    costPrice: 145,
    stock: 54,
    lowStockThreshold: 12,
    supplierName: 'Peek Freans EBM',
    icon: '🍪',
    image: './products/biscuits-pack.jpg',
    isAvailable: true,
    description: 'Crisp classic egg & milk biscuits packed in stay-fresh twin-wrap family box.'
  },
  {
    id: 'p8',
    sku: '896100300302',
    name: "Lay's Classic Salted (Large)",
    category: 'Snacks & Biscuits',
    portionSize: '65g Party Pack',
    price: 120,
    costPrice: 95,
    stock: 6,
    lowStockThreshold: 15,
    supplierName: 'PepsiCo Snacks Dist.',
    icon: '🥔',
    image: './products/potato-chips.jpg',
    isAvailable: true,
    description: 'Thinly sliced golden potatoes seasoned lightly with pure sea salt.'
  },
  {
    id: 'p9',
    sku: '896100400401',
    name: 'Tapal Danedar Tea (450g)',
    category: 'Tea & Cold Drinks',
    portionSize: '450g Jar / Soft Pack',
    price: 890,
    costPrice: 770,
    stock: 34,
    lowStockThreshold: 10,
    supplierName: 'Tapal Tea Pvt Ltd',
    icon: '🫖',
    image: './products/black-tea.jpg',
    isAvailable: true,
    description: 'Rich aromatic Kenyan black tea granules for strong everyday chai.'
  },
  {
    id: 'p10',
    sku: '896100400402',
    name: 'Nestlé Pure Life Water (1.5L)',
    category: 'Tea & Cold Drinks',
    portionSize: '1.5 Litre Bottle',
    price: 110,
    costPrice: 78,
    stock: 95,
    lowStockThreshold: 24,
    supplierName: 'Nestlé Waters Dist.',
    icon: '💧',
    image: './products/mineral-water.jpg',
    isAvailable: true,
    description: 'Purified drinking water balanced with essential minerals.'
  },
  {
    id: 'p11',
    sku: '896100400403',
    name: 'Pepsi Cola Bottle (1.5L)',
    category: 'Tea & Cold Drinks',
    portionSize: '1.5 Litre PET Bottle',
    price: 210,
    costPrice: 175,
    stock: 0,
    lowStockThreshold: 15,
    supplierName: 'PepsiCo Bottlers',
    icon: '🥤',
    image: './products/cola-bottle.svg',
    isAvailable: false,
    description: 'Chilled family-size carbonated cola soft drink.'
  },
  {
    id: 'p12',
    sku: '896100500501',
    name: 'Sunsilk Smooth Shampoo (340ml)',
    category: 'Personal Care',
    portionSize: '340ml Bottle',
    price: 690,
    costPrice: 560,
    stock: 22,
    lowStockThreshold: 8,
    supplierName: 'Unilever Personal Care',
    icon: '🧴',
    image: './products/shampoo-bottle.svg',
    isAvailable: true,
    description: 'Nourishing black-shine and smooth manageability hair shampoo.'
  },
  {
    id: 'p13',
    sku: '896100500502',
    name: 'Safeguard Bath Soap (3-Pack)',
    category: 'Personal Care',
    portionSize: '3 x 135g Bundle',
    price: 360,
    costPrice: 295,
    stock: 40,
    lowStockThreshold: 10,
    supplierName: 'P&G Hygiene Dist.',
    icon: '🧼',
    image: './products/bath-soap.svg',
    isAvailable: true,
    description: 'Antibacterial family bath soap bundle in pure white classic scent.'
  },
  {
    id: 'p14',
    sku: '896100600601',
    name: 'Surf Excel Washing Powder (1kg)',
    category: 'Household & Cleaning',
    portionSize: '1kg Pouch',
    price: 580,
    costPrice: 495,
    stock: 30,
    lowStockThreshold: 10,
    supplierName: 'Unilever Home Care',
    icon: '🧺',
    image: './products/washing-powder.svg',
    isAvailable: true,
    description: 'Quick-wash stain removal laundry detergent powder for machine and hand wash.'
  },
  {
    id: 'p15',
    sku: '896100600602',
    name: 'Rose Petal Facial Tissue Box',
    category: 'Household & Cleaning',
    portionSize: '150 Pulls (2-Ply)',
    price: 240,
    costPrice: 185,
    stock: 45,
    lowStockThreshold: 12,
    supplierName: 'Packages Limited',
    icon: '🧻',
    image: './products/facial-tissue.svg',
    isAvailable: true,
    description: 'Ultra-soft 2-ply virgin pulp facial tissues in pop-up dispenser box.'
  }
];

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'DinePos',
  subTitle: 'Retail & POS Suite',
  stationName: 'Station 1 (Admin)',
  cashierName: 'John Doe',
  taxRate: 0.08, // 8% matching Stitch screen calculation
  currencySymbol: 'Rs.',
  address: '124 Market Street, Suite 400',
  phone: '+1 (555) 234-5678',
  receiptHeader: 'Thank you for shopping with us!',
  receiptFooter: 'Please retain receipt for returns or exchanges within 7 days.',
  printerEnabled: true,
  offlineSyncStatus: 'synced'
};

import { 
  INITIAL_TRANSACTIONS, 
  INITIAL_EXPENSES, 
  INITIAL_BOOKING_SHEETS, 
  INITIAL_SHIFTS, 
  INITIAL_BOOKERS,
  INITIAL_CUSTOMERS,
  INITIAL_CUSTOMER_LEDGERS
} from './seedData';

export async function initializeDatabase() {
  const productCount = await db.products.count();
  const sampleProduct = await db.products.get('p1');
  if (productCount === 0) {
    await db.products.bulkAdd(INITIAL_PRODUCTS);
  } else if (
    sampleProduct &&
    (sampleProduct.name === 'Cappuccino' || sampleProduct.name === 'Chicken Biryani (Special)')
  ) {
    // Seamlessly upgrade legacy restaurant demo seed items to the Super Store catalog
    const legacyIds = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
    await db.products.bulkDelete(legacyIds);
    await db.products.bulkPut(INITIAL_PRODUCTS);
  } else {
    // Attach default product images to existing seed items if missing
    for (const seedProd of INITIAL_PRODUCTS) {
      if (!seedProd.image) continue;
      const existing = await db.products.get(seedProd.id);
      if (existing && !existing.image) {
        await db.products.update(seedProd.id, { image: seedProd.image });
      }
    }
  }

  const transactionCount = await db.transactions.count();
  if (transactionCount === 0) {
    await db.transactions.bulkAdd(INITIAL_TRANSACTIONS);
  }

  const expenseCount = await db.expenses.count();
  if (expenseCount === 0) {
    await db.expenses.bulkAdd(INITIAL_EXPENSES);
  }

  const bookingSheetsCount = await db.bookingSheets.count();
  if (bookingSheetsCount === 0) {
    await db.bookingSheets.bulkAdd(INITIAL_BOOKING_SHEETS);
  }

  const shiftCount = await db.shifts.count();
  if (shiftCount === 0) {
    await db.shifts.bulkAdd(INITIAL_SHIFTS);
  }

  const bookersCount = await db.bookers.count();
  if (bookersCount === 0) {
    await db.bookers.bulkAdd(INITIAL_BOOKERS);
  }

  const customerCount = await db.customers.count();
  if (customerCount === 0) {
    await db.customers.bulkAdd(INITIAL_CUSTOMERS);
  }

  const ledgerCount = await db.customerLedgers.count();
  if (ledgerCount === 0) {
    await db.customerLedgers.bulkAdd(INITIAL_CUSTOMER_LEDGERS);
  }

  const settingsSaved = await db.settings.get('storeConfig');
  if (!settingsSaved) {
    await db.settings.put({ key: 'storeConfig', value: DEFAULT_SETTINGS });
  }
}

