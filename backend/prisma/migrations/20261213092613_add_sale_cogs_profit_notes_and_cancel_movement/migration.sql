-- AlterEnum
ALTER TYPE "InventoryMovementType" ADD VALUE 'SALE_CANCELLED';

-- AlterTable
ALTER TABLE "sales" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "profit" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "totalCogs" DECIMAL(12,2) NOT NULL DEFAULT 0;
