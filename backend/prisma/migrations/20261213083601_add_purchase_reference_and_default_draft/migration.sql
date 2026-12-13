-- AlterTable
ALTER TABLE "purchases" ADD COLUMN     "receivedAt" TIMESTAMP(3),
ADD COLUMN     "referenceNumber" VARCHAR(64),
ALTER COLUMN "status" SET DEFAULT 'DRAFT';

-- CreateIndex
CREATE INDEX "purchases_shopId_status_idx" ON "purchases"("shopId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "purchases_shopId_referenceNumber_key" ON "purchases"("shopId", "referenceNumber");
