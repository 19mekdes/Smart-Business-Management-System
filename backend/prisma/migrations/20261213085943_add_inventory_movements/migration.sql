-- CreateEnum
CREATE TYPE "InventoryMovementType" AS ENUM ('PURCHASE_RECEIVED', 'SALE', 'RETURN', 'ADJUSTMENT');

-- CreateTable
CREATE TABLE "inventory_movements" (
    "id" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "userId" UUID,
    "movementType" "InventoryMovementType" NOT NULL,
    "quantityChange" INTEGER NOT NULL,
    "previousQuantity" INTEGER,
    "newQuantity" INTEGER,
    "referenceId" VARCHAR(100),
    "notes" TEXT,
    "movementDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inventory_movements_shopId_movementDate_idx" ON "inventory_movements"("shopId", "movementDate");

-- CreateIndex
CREATE INDEX "inventory_movements_shopId_productId_movementDate_idx" ON "inventory_movements"("shopId", "productId", "movementDate");

-- CreateIndex
CREATE INDEX "inventory_movements_shopId_movementType_movementDate_idx" ON "inventory_movements"("shopId", "movementType", "movementDate");

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_productId_shopId_fkey" FOREIGN KEY ("productId", "shopId") REFERENCES "products"("id", "shopId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_userId_shopId_fkey" FOREIGN KEY ("userId", "shopId") REFERENCES "users"("id", "shopId") ON DELETE RESTRICT ON UPDATE CASCADE;
