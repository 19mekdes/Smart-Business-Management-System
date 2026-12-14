-- AlterTable
ALTER TABLE "stock_alerts" ADD COLUMN     "acknowledgedAt" TIMESTAMP(3),
ADD COLUMN     "acknowledgedById" UUID,
ADD COLUMN     "minimumStockAtAlert" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "quantityAtAlert" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "stock_alerts_shopId_alertType_status_idx" ON "stock_alerts"("shopId", "alertType", "status");

-- CreateIndex
CREATE INDEX "stock_alerts_shopId_acknowledgedById_idx" ON "stock_alerts"("shopId", "acknowledgedById");

-- Partial unique index: guarantee at most one open (ACTIVE or ACKNOWLEDGED) alert per shop, product, and alertType while preserving unlimited historical RESOLVED alerts
CREATE UNIQUE INDEX "stock_alerts_open_unique_idx" ON "stock_alerts"("shopId", "productId", "alertType") WHERE "status" IN ('ACTIVE', 'ACKNOWLEDGED');

-- AddForeignKey
ALTER TABLE "stock_alerts" ADD CONSTRAINT "stock_alerts_acknowledgedById_shopId_fkey" FOREIGN KEY ("acknowledgedById", "shopId") REFERENCES "users"("id", "shopId") ON DELETE RESTRICT ON UPDATE CASCADE;
