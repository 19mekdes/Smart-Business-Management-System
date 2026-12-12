import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { Prisma, PrismaClient } from '../src/generated/prisma/client';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to run isolation verification.');
}

const pool = new Pool({ connectionString: databaseUrl });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main(): Promise<void> {
  const shopA = await prisma.shop.findUnique({
    where: { email: 'contact@sunrisemart.example.com' },
  });
  const shopB = await prisma.shop.findUnique({
    where: { email: 'contact@bluepeakelec.example.com' },
  });

  if (!shopA || !shopB) {
    throw new Error('Seed shops not found. Run `npm run prisma:seed` first.');
  }

  // 1. Verify Shop A tenant-scoped queries exclude Shop B's products and users
  const [shopAProducts, shopBProducts, shopAUsers, shopBUsers] = await Promise.all([
    prisma.product.findMany({ where: { shopId: shopA.id } }),
    prisma.product.findMany({ where: { shopId: shopB.id } }),
    prisma.user.findMany({ where: { shopId: shopA.id } }),
    prisma.user.findMany({ where: { shopId: shopB.id } }),
  ]);

  const shopBProductIds = new Set(shopBProducts.map((p) => p.id));
  const shopBUserIds = new Set(shopBUsers.map((u) => u.id));

  const leakedProducts = shopAProducts.filter((p) => shopBProductIds.has(p.id));
  const leakedUsers = shopAUsers.filter((u) => shopBUserIds.has(u.id));

  if (leakedProducts.length > 0 || leakedUsers.length > 0) {
    throw new Error('Tenant isolation check failed: cross-shop records returned.');
  }

  // Explicit cross-tenant lookup test: Shop A querying a known Shop B product ID with shopId scope
  const targetShopBProduct = shopBProducts[0];
  const crossTenantProductLookup = await prisma.product.findFirst({
    where: {
      id: targetShopBProduct.id,
      shopId: shopA.id,
    },
  });
  if (crossTenantProductLookup !== null) {
    throw new Error('Shop A retrieved a Shop B product via tenant-scoped query!');
  }

  const targetShopBUser = shopBUsers[0];
  const crossTenantUserLookup = await prisma.user.findFirst({
    where: {
      id: targetShopBUser.id,
      shopId: shopA.id,
    },
  });
  if (crossTenantUserLookup !== null) {
    throw new Error('Shop A retrieved a Shop B user via tenant-scoped query!');
  }

  // 2. Verify PostgreSQL composite FK blocks linking Shop A product to Shop B category
  const shopBCategory = await prisma.category.findFirst({
    where: { shopId: shopB.id },
  });
  if (!shopBCategory) {
    throw new Error('Shop B category not found.');
  }

  let fkRejected = false;
  try {
    await prisma.product.create({
      data: {
        shopId: shopA.id,
        categoryId: shopBCategory.id,
        name: 'Cross-Tenant Violation Test Product',
        sku: 'INVALID-CROSS-TENANT',
        sellingPrice: '10.00',
        minimumStock: 1,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      fkRejected = true;
    } else {
      throw error;
    }
  }

  if (!fkRejected) {
    throw new Error('Expected PostgreSQL foreign key constraint P2003 to block cross-tenant relation!');
  }

  const tablesResult = await pool.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
  );
  const fkResult = await pool.query<{ fk_count: number }>(
    "SELECT count(*)::int AS fk_count FROM information_schema.table_constraints WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY'"
  );

  console.log(
    `PASS: PostgreSQL tables (${tablesResult.rows.length}):`,
    tablesResult.rows.map((r) => r.tablename).join(', ')
  );
  console.log('PASS: Foreign key constraints in public schema =', fkResult.rows[0].fk_count);
  console.log('PASS: Shop A products count =', shopAProducts.length, '| Shop B products count =', shopBProducts.length);
  console.log('PASS: Shop A users count =', shopAUsers.length, '| Shop B users count =', shopBUsers.length);
  console.log('PASS: Shop A cannot retrieve Shop B products or users via tenant-scoped queries.');
  console.log('PASS: PostgreSQL composite FK rejected cross-shop Product -> Category reference (P2003).');
}

main()
  .catch((error) => {
    console.error('Isolation verification failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
