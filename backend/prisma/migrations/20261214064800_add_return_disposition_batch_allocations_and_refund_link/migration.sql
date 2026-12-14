-- CreateEnum
CREATE TYPE "ReturnDisposition" AS ENUM ('RESTOCK', 'DAMAGED');

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "returnId" UUID;

-- AlterTable
ALTER TABLE "return_items" ADD COLUMN     "disposition" "ReturnDisposition" NOT NULL DEFAULT 'RESTOCK',
ADD COLUMN     "fifoCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "saleItemId" UUID NOT NULL;

-- AlterTable
ALTER TABLE "returns" ADD COLUMN     "returnNumber" VARCHAR(50),
ADD COLUMN     "totalFifoCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "totalReturnAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "return_batch_allocations" (
    "id" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "returnItemId" UUID NOT NULL,
    "batchConsumptionId" UUID NOT NULL,
    "inventoryBatchId" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitCost" DECIMAL(12,2) NOT NULL,
    "disposition" "ReturnDisposition" NOT NULL,

    CONSTRAINT "return_batch_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "return_batch_allocations_shopId_returnItemId_idx" ON "return_batch_allocations"("shopId", "returnItemId");

-- CreateIndex
CREATE INDEX "return_batch_allocations_shopId_batchConsumptionId_idx" ON "return_batch_allocations"("shopId", "batchConsumptionId");

-- CreateIndex
CREATE INDEX "return_batch_allocations_shopId_inventoryBatchId_idx" ON "return_batch_allocations"("shopId", "inventoryBatchId");

-- CreateIndex
CREATE UNIQUE INDEX "return_batch_allocations_returnItemId_batchConsumptionId_key" ON "return_batch_allocations"("returnItemId", "batchConsumptionId");

-- CreateIndex
CREATE UNIQUE INDEX "batch_consumptions_id_shopId_key" ON "batch_consumptions"("id", "shopId");

-- CreateIndex
CREATE INDEX "payments_shopId_returnId_idx" ON "payments"("shopId", "returnId");

-- CreateIndex
CREATE INDEX "return_items_shopId_saleItemId_idx" ON "return_items"("shopId", "saleItemId");

-- CreateIndex
CREATE UNIQUE INDEX "return_items_id_shopId_key" ON "return_items"("id", "shopId");

-- CreateIndex
CREATE UNIQUE INDEX "return_items_returnId_saleItemId_key" ON "return_items"("returnId", "saleItemId");

-- CreateIndex
CREATE INDEX "returns_shopId_status_idx" ON "returns"("shopId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "returns_shopId_returnNumber_key" ON "returns"("shopId", "returnNumber");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_returnId_shopId_fkey" FOREIGN KEY ("returnId", "shopId") REFERENCES "returns"("id", "shopId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_saleItemId_shopId_fkey" FOREIGN KEY ("saleItemId", "shopId") REFERENCES "sale_items"("id", "shopId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_batch_allocations" ADD CONSTRAINT "return_batch_allocations_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_batch_allocations" ADD CONSTRAINT "return_batch_allocations_returnItemId_shopId_fkey" FOREIGN KEY ("returnItemId", "shopId") REFERENCES "return_items"("id", "shopId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_batch_allocations" ADD CONSTRAINT "return_batch_allocations_batchConsumptionId_shopId_fkey" FOREIGN KEY ("batchConsumptionId", "shopId") REFERENCES "batch_consumptions"("id", "shopId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_batch_allocations" ADD CONSTRAINT "return_batch_allocations_inventoryBatchId_shopId_fkey" FOREIGN KEY ("inventoryBatchId", "shopId") REFERENCES "inventory_batches"("id", "shopId") ON DELETE RESTRICT ON UPDATE CASCADE;
