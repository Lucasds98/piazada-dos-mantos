/*
  Warnings:

  - Added the required column `modelo` to the `product_variants` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "public"."ProductVariantModel" AS ENUM ('TORCEDOR', 'JOGADOR', 'TORCEDOR_JOGADOR', 'RETRO');

-- CreateEnum
CREATE TYPE "public"."ProductAvailability" AS ENUM ('PRONTA_ENTREGA', 'SOB_ENCOMENDA');

-- AlterTable
ALTER TABLE "public"."product_variants" ADD COLUMN     "ativo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "descricao" TEXT,
ADD COLUMN     "disponibilidade" "public"."ProductAvailability" NOT NULL DEFAULT 'PRONTA_ENTREGA',
ADD COLUMN     "manga" "public"."SleeveType" NOT NULL DEFAULT 'SHORT',
ADD COLUMN     "modelo" "public"."ProductVariantModel" NOT NULL,
ADD COLUMN     "ordem" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "prazoDias" INTEGER;

-- DropEnum
DROP TYPE "public"."ProductModelType";

-- CreateIndex
CREATE INDEX "product_variants_productId_idx" ON "public"."product_variants"("productId");

-- CreateIndex
CREATE INDEX "product_variants_modelo_idx" ON "public"."product_variants"("modelo");

-- CreateIndex
CREATE INDEX "product_variants_ativo_idx" ON "public"."product_variants"("ativo");
