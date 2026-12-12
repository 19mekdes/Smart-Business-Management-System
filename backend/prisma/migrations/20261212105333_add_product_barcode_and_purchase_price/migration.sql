-- AlterTable
ALTER TABLE "products" ADD COLUMN     "barcode" VARCHAR(64),
ADD COLUMN     "purchasePrice" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "products_shopId_barcode_idx" ON "products"("shopId", "barcode");
