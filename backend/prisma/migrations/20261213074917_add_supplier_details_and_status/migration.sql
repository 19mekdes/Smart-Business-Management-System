
CREATE TYPE "SupplierStatus" AS ENUM ('ACTIVE', 'INACTIVE');

ALTER TABLE "suppliers" ADD COLUMN     "alternativePhone" VARCHAR(30),
ADD COLUMN     "description" TEXT,
ADD COLUMN     "status" "SupplierStatus" NOT NULL DEFAULT 'ACTIVE';


CREATE INDEX "suppliers_shopId_status_idx" ON "suppliers"("shopId", "status");
