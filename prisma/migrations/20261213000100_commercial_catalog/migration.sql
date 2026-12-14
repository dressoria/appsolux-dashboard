-- AlterTable
ALTER TABLE "LightweightProduct" ADD COLUMN     "benefits" TEXT,
ADD COLUMN     "commercialDescription" TEXT,
ADD COLUMN     "commercialName" TEXT,
ADD COLUMN     "composition" TEXT,
ADD COLUMN     "precautions" TEXT,
ADD COLUMN     "retailEnabled" BOOLEAN,
ADD COLUMN     "retailPriceLevels" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "searchAliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "usageInstructions" TEXT,
ADD COLUMN     "wholesaleEnabled" BOOLEAN,
ADD COLUMN     "wholesaleMinimum" DECIMAL(12,4),
ADD COLUMN     "wholesalePriceLevels" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "LightweightCustomer" ADD COLUMN     "commercialBlocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "creditLimit" DECIMAL(12,2),
ADD COLUMN     "creditTermsDays" INTEGER,
ADD COLUMN     "dispatchWithoutAdvance" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "prepaymentRequired" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "SalesOrder" ADD COLUMN     "reservationExpiresAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ProductImage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "position" INTEGER NOT NULL DEFAULT 0,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "externalEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryReservation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DECIMAL(14,4) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryReservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductImage_storageKey_key" ON "ProductImage"("storageKey");

-- CreateIndex
CREATE INDEX "ProductImage_tenantId_productId_position_idx" ON "ProductImage"("tenantId", "productId", "position");

-- CreateIndex
CREATE INDEX "InventoryReservation_tenantId_warehouseId_productId_expires_idx" ON "InventoryReservation"("tenantId", "warehouseId", "productId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryReservation_orderId_warehouseId_productId_key" ON "InventoryReservation"("orderId", "warehouseId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "LightweightProduct_id_tenantId_key" ON "LightweightProduct"("id", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesOrder_id_tenantId_key" ON "SalesOrder"("id", "tenantId");

-- AddForeignKey
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_productId_tenantId_fkey" FOREIGN KEY ("productId", "tenantId") REFERENCES "LightweightProduct"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryReservation" ADD CONSTRAINT "InventoryReservation_orderId_tenantId_fkey" FOREIGN KEY ("orderId", "tenantId") REFERENCES "SalesOrder"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;


-- A second line of defence for existing POS, transfers, adjustments and receipts:
-- no stock reduction may consume active reservations. Locking the physical row
-- serializes reservation inserts with direct balance writes in other services.
CREATE FUNCTION facturom_guard_reserved_stock() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE reserved numeric;
BEGIN
  SELECT COALESCE(SUM(quantity), 0) INTO reserved FROM "InventoryReservation"
    WHERE "tenantId" = OLD."tenantId" AND "warehouseId" = OLD."warehouseId"
      AND "productId" = OLD."productId" AND "expiresAt" > (statement_timestamp() AT TIME ZONE 'UTC');
  IF TG_OP = 'DELETE' THEN
    IF reserved > 0 THEN RAISE EXCEPTION 'Saldo con reservas vigentes' USING ERRCODE = '23514'; END IF;
    RETURN OLD;
  END IF;
  IF reserved > 0 AND (NEW.quantity < reserved OR NEW."tenantId" <> OLD."tenantId" OR NEW."warehouseId" <> OLD."warehouseId" OR NEW."productId" <> OLD."productId") THEN
    RAISE EXCEPTION 'Stock comprometido en reservas vigentes' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER facturom_reserved_stock BEFORE UPDATE OR DELETE ON "InventoryStockBalance"
  FOR EACH ROW EXECUTE FUNCTION facturom_guard_reserved_stock();

CREATE FUNCTION facturom_guard_reservation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE physical numeric; reserved numeric;
BEGIN
  SELECT quantity INTO physical FROM "InventoryStockBalance"
    WHERE "tenantId" = NEW."tenantId" AND "warehouseId" = NEW."warehouseId" AND "productId" = NEW."productId" FOR UPDATE;
  IF physical IS NULL OR NEW.quantity <= 0 THEN
    RAISE EXCEPTION 'Saldo o cantidad de reserva no válido' USING ERRCODE = '23514';
  END IF;
  SELECT COALESCE(SUM(quantity), 0) INTO reserved FROM "InventoryReservation"
    WHERE "tenantId" = NEW."tenantId" AND "warehouseId" = NEW."warehouseId" AND "productId" = NEW."productId"
      AND id <> NEW.id AND "expiresAt" > (statement_timestamp() AT TIME ZONE 'UTC');
  IF NEW."expiresAt" > (statement_timestamp() AT TIME ZONE 'UTC') AND reserved + NEW.quantity > physical THEN
    RAISE EXCEPTION 'Stock disponible insuficiente para reserva' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER facturom_reservation_available BEFORE INSERT OR UPDATE ON "InventoryReservation"
  FOR EACH ROW EXECUTE FUNCTION facturom_guard_reservation();

-- Enforce tenant ownership of image metadata and reservation orders at the DB layer.
-- Existing references and imageStorageKey are deliberately preserved.
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_positive_metadata" CHECK ("byteSize" > 0 AND width > 0 AND height > 0 AND position >= 0);
CREATE UNIQUE INDEX "ProductImage_one_primary" ON "ProductImage"("tenantId", "productId") WHERE "isPrimary" = true;
ALTER TABLE "InventoryReservation" ADD CONSTRAINT "InventoryReservation_positive" CHECK (quantity > 0);
