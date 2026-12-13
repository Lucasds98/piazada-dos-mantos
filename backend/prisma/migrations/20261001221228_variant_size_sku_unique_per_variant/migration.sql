-- DropIndex
DROP INDEX "public"."product_variant_sizes_sku_key";

-- CreateIndex
CREATE UNIQUE INDEX "product_variant_sizes_variantId_sku_key" ON "public"."product_variant_sizes"("variantId", "sku");

