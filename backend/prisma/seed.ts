import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import {
  AlertStatus,
  AlertType,
  PrismaClient,
  ProductStatus,
  PurchaseStatus,
  ShopStatus,
  UserRole,
  UserStatus,
} from '../src/generated/prisma/client';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to run the database seed.');
}

const pool = new Pool({ connectionString: databaseUrl });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const DEV_SEED_PASSWORD = 'DevPassword!2026';

interface SeedUser {
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
}

interface SeedCategory {
  key: string;
  name: string;
  description: string;
}

interface SeedSupplier {
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
}

interface SeedProduct {
  categoryKey: string;
  name: string;
  sku: string;
  description: string;
  unit: string;
  sellingPrice: string;
  minimumStock: number;
  initialQty: number;
  unitCost: string;
}

interface ShopSeedConfig {
  shopName: string;
  email: string;
  phone: string;
  address: string;
  users: SeedUser[];
  categories: SeedCategory[];
  suppliers: SeedSupplier[];
  products: SeedProduct[];
}

const SHOPS_TO_SEED: ShopSeedConfig[] = [
  {
    shopName: 'Sunrise Mart',
    email: 'contact@sunrisemart.example.com',
    phone: '+251-900-000-101',
    address: '101 Sample Market Street, Block A',
    users: [
      {
        fullName: 'Abebe Tadesse (Demo Owner)',
        email: 'owner.sunrise@example.com',
        phone: '+251-900-000-111',
        role: UserRole.OWNER,
      },
      {
        fullName: 'Sara Bekele (Demo Manager)',
        email: 'manager.sunrise@example.com',
        phone: '+251-900-000-112',
        role: UserRole.MANAGER,
      },
      {
        fullName: 'Dawit Kebede (Demo Cashier)',
        email: 'cashier.sunrise@example.com',
        phone: '+251-900-000-113',
        role: UserRole.CASHIER,
      },
    ],
    categories: [
      {
        key: 'beverages',
        name: 'Beverages',
        description: 'Bottled water, juices, and soft drinks',
      },
      {
        key: 'dryGoods',
        name: 'Dry Goods',
        description: 'Packaged grains, pasta, and pantry staples',
      },
      {
        key: 'household',
        name: 'Household Supplies',
        description: 'Cleaning supplies and everyday essentials',
      },
    ],
    suppliers: [
      {
        name: 'EthioWholesale Distributors',
        contactPerson: 'Hanna Girma',
        phone: '+251-900-000-121',
        email: 'orders@ethiowholesale.example.com',
        address: 'Warehouse District 4',
      },
      {
        name: 'Valley Food Supply Co.',
        contactPerson: 'Yonas Alemu',
        phone: '+251-900-000-122',
        email: 'supply@valleyfood.example.com',
        address: 'Industrial Zone 2',
      },
    ],
    products: [
      {
        categoryKey: 'beverages',
        name: 'Spring Mineral Water 1L',
        sku: 'SM-BEV-001',
        description: '1 liter bottled natural spring water',
        unit: 'bottle',
        sellingPrice: '25.00',
        minimumStock: 20,
        initialQty: 80,
        unitCost: '16.00',
      },
      {
        categoryKey: 'dryGoods',
        name: 'Golden Wheat Pasta 500g',
        sku: 'SM-DRY-002',
        description: '500g durum wheat spaghetti pack',
        unit: 'pack',
        sellingPrice: '65.00',
        minimumStock: 15,
        initialQty: 45,
        unitCost: '48.00',
      },
      {
        categoryKey: 'household',
        name: 'Lemon Dish Soap 750ml',
        sku: 'SM-HOU-003',
        description: 'Liquid dishwashing detergent',
        unit: 'bottle',
        sellingPrice: '110.00',
        minimumStock: 10,
        initialQty: 8,
        unitCost: '82.00',
      },
    ],
  },
  {
    shopName: 'BluePeak Electronics',
    email: 'contact@bluepeakelec.example.com',
    phone: '+251-900-000-201',
    address: '202 Sample Plaza, Suite 12',
    users: [
      {
        fullName: 'Mekonnen Tesfaye (Demo Owner)',
        email: 'owner.bluepeak@example.com',
        phone: '+251-900-000-211',
        role: UserRole.OWNER,
      },
      {
        fullName: 'Tigist Haile (Demo Manager)',
        email: 'manager.bluepeak@example.com',
        phone: '+251-900-000-212',
        role: UserRole.MANAGER,
      },
      {
        fullName: 'Biniyam Solomon (Demo Cashier)',
        email: 'cashier.bluepeak@example.com',
        phone: '+251-900-000-213',
        role: UserRole.CASHIER,
      },
    ],
    categories: [
      {
        key: 'accessories',
        name: 'Phone Accessories',
        description: 'Chargers, cases, and screen protectors',
      },
      {
        key: 'peripherals',
        name: 'Computer Peripherals',
        description: 'Keyboards, mice, and USB hubs',
      },
      {
        key: 'cables',
        name: 'Cables & Adapters',
        description: 'USB-C, HDMI, and power adapters',
      },
    ],
    suppliers: [
      {
        name: 'Apex Tech Imports',
        contactPerson: 'Robel Desta',
        phone: '+251-900-000-221',
        email: 'sales@apextech.example.com',
        address: 'Tech Hub Center 7',
      },
      {
        name: 'Metro Gadget Wholesale',
        contactPerson: 'Selamawit Assefa',
        phone: '+251-900-000-222',
        email: 'info@metrogadget.example.com',
        address: 'Commerce Avenue 19',
      },
    ],
    products: [
      {
        categoryKey: 'accessories',
        name: 'Fast USB-C Wall Charger 20W',
        sku: 'BP-ACC-001',
        description: '20W USB-C PD compact wall adapter',
        unit: 'unit',
        sellingPrice: '450.00',
        minimumStock: 10,
        initialQty: 25,
        unitCost: '310.00',
      },
      {
        categoryKey: 'peripherals',
        name: 'Wireless Optical Mouse',
        sku: 'BP-PER-002',
        description: '2.4GHz ergonomic wireless mouse',
        unit: 'unit',
        sellingPrice: '620.00',
        minimumStock: 8,
        initialQty: 18,
        unitCost: '430.00',
      },
      {
        categoryKey: 'cables',
        name: 'Braided HDMI 2.0 Cable 2m',
        sku: 'BP-CAB-003',
        description: '2-meter 4K braided HDMI cable',
        unit: 'piece',
        sellingPrice: '280.00',
        minimumStock: 12,
        initialQty: 30,
        unitCost: '175.00',
      },
    ],
  },
];

async function seedShop(config: ShopSeedConfig, passwordHash: string): Promise<void> {
  const existing = await prisma.shop.findUnique({
    where: { email: config.email },
  });
  if (existing) {
    console.log(`Shop "${config.shopName}" already exists; skipping.`);
    return;
  }

  await prisma.$transaction(async (tx) => {
    const shop = await tx.shop.create({
      data: {
        shopName: config.shopName,
        email: config.email,
        phone: config.phone,
        address: config.address,
        status: ShopStatus.ACTIVE,
      },
    });

    const createdUsers = await Promise.all(
      config.users.map((u) =>
        tx.user.create({
          data: {
            shopId: shop.id,
            fullName: u.fullName,
            email: u.email,
            password: passwordHash,
            phone: u.phone,
            role: u.role,
            status: UserStatus.ACTIVE,
          },
        })
      )
    );

    const owner = createdUsers.find((u) => u.role === UserRole.OWNER) ?? createdUsers[0];
    const manager = createdUsers.find((u) => u.role === UserRole.MANAGER) ?? owner;

    const categoryMap = new Map<string, string>();
    for (const c of config.categories) {
      const created = await tx.category.create({
        data: {
          shopId: shop.id,
          name: c.name,
          description: c.description,
        },
      });
      categoryMap.set(c.key, created.id);
    }

    const createdSuppliers = await Promise.all(
      config.suppliers.map((s) =>
        tx.supplier.create({
          data: {
            shopId: shop.id,
            name: s.name,
            contactPerson: s.contactPerson,
            phone: s.phone,
            email: s.email,
            address: s.address,
          },
        })
      )
    );

    const totalPurchaseAmount = config.products.reduce(
      (sum, item) => sum + item.initialQty * Number(item.unitCost),
      0
    );

    const purchase = await tx.purchase.create({
      data: {
        shopId: shop.id,
        supplierId: createdSuppliers[0].id,
        userId: manager.id,
        totalAmount: totalPurchaseAmount.toFixed(2),
        status: PurchaseStatus.RECEIVED,
      },
    });

    for (const p of config.products) {
      const categoryId = categoryMap.get(p.categoryKey);
      if (!categoryId) {
        throw new Error(`Missing category key "${p.categoryKey}" for product "${p.name}"`);
      }

      const product = await tx.product.create({
        data: {
          shopId: shop.id,
          categoryId,
          name: p.name,
          sku: p.sku,
          description: p.description,
          unit: p.unit,
          sellingPrice: p.sellingPrice,
          minimumStock: p.minimumStock,
          status: ProductStatus.ACTIVE,
        },
      });

      const subtotal = (p.initialQty * Number(p.unitCost)).toFixed(2);
      const purchaseItem = await tx.purchaseItem.create({
        data: {
          shopId: shop.id,
          purchaseId: purchase.id,
          productId: product.id,
          quantity: p.initialQty,
          unitCost: p.unitCost,
          subtotal,
        },
      });

      await tx.inventoryBatch.create({
        data: {
          shopId: shop.id,
          productId: product.id,
          purchaseItemId: purchaseItem.id,
          quantityReceived: p.initialQty,
          remainingQuantity: p.initialQty,
          unitCost: p.unitCost,
        },
      });

      await tx.inventory.create({
        data: {
          shopId: shop.id,
          productId: product.id,
          quantity: p.initialQty,
        },
      });

      if (p.initialQty <= p.minimumStock) {
        await tx.stockAlert.create({
          data: {
            shopId: shop.id,
            productId: product.id,
            alertType: p.initialQty === 0 ? AlertType.OUT_OF_STOCK : AlertType.LOW_STOCK,
            message: `${product.name} stock (${p.initialQty}) is at or below minimum threshold (${p.minimumStock}).`,
            status: AlertStatus.ACTIVE,
          },
        });
      }
    }

    await tx.auditLog.create({
      data: {
        shopId: shop.id,
        userId: owner.id,
        action: 'SEED_SHOP_INITIALIZED',
        entity: 'Shop',
        entityId: shop.id,
        description: `Seeded ${config.shopName} with ${createdUsers.length} users, ${config.categories.length} categories, ${config.suppliers.length} suppliers, and ${config.products.length} products.`,
      },
    });

    console.log(`Seeded shop: ${shop.shopName} (${shop.id})`);
  });
}

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEV_SEED_PASSWORD, 10);

  for (const shopConfig of SHOPS_TO_SEED) {
    await seedShop(shopConfig, passwordHash);
  }
}

main()
  .catch((error) => {
    console.error('Database seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
