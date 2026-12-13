/*
  Warnings:

  - Added the required column `updatedAt` to the `payments` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "SalePaymentStatus" AS ENUM ('UNPAID', 'PARTIALLY_PAID', 'PAID');

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'OTHER';

-- AlterEnum
ALTER TYPE "PaymentStatus" ADD VALUE 'REFUNDED';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "userId" UUID;

-- AlterTable
ALTER TABLE "sales" ADD COLUMN     "paymentStatus" "SalePaymentStatus" NOT NULL DEFAULT 'UNPAID';

-- CreateIndex
CREATE INDEX "payments_shopId_userId_idx" ON "payments"("shopId", "userId");

-- CreateIndex
CREATE INDEX "payments_shopId_status_idx" ON "payments"("shopId", "status");

-- CreateIndex
CREATE INDEX "sales_shopId_paymentStatus_idx" ON "sales"("shopId", "paymentStatus");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_userId_shopId_fkey" FOREIGN KEY ("userId", "shopId") REFERENCES "users"("id", "shopId") ON DELETE RESTRICT ON UPDATE CASCADE;
