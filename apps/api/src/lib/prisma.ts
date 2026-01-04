import { config } from 'dotenv';
import { resolve } from 'path';

// Force load .env from api directory (override system env)
config({ path: resolve(__dirname, '../../.env'), override: true });

import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  log: ['error', 'warn'],
});

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
