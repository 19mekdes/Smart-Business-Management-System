import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client';
import { env } from './env';

const globalForPrisma = globalThis as unknown as {
  pgPool?: Pool;
  prisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  if (!env.databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not set.');
  }

  const pool =
    globalForPrisma.pgPool ??
    new Pool({
      connectionString: env.databaseUrl,
    });

  if (env.nodeEnv !== 'production') {
    globalForPrisma.pgPool = pool;
  }

  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (env.nodeEnv !== 'production') {
  globalForPrisma.prisma = prisma;
}
