/*
  Warnings:

  - You are about to drop the column `cor` on the `product_variants` table. All the data in the column will be lost.
  - You are about to drop the column `stockId` on the `product_variants` table. All the data in the column will be lost.
  - You are about to drop the column `escudo` on the `teams` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[slug]` on the table `banners` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[slug]` on the table `seasons` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[slug]` on the table `sizes` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[slug]` on the table `suppliers` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `slug` to the `seasons` table without a default value. This is not possible if the table is not empty.
  - Added the required column `slug` to the `sizes` table without a default value. This is not possible if the table is not empty.
  - Added the required column `slug` to the `suppliers` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "public"."product_variants" DROP CONSTRAINT "product_variants_stockId_fkey";

-- AlterTable
ALTER TABLE "public"."banners" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "slug" TEXT;

-- AlterTable
ALTER TABLE "public"."competitions" ADD COLUMN     "ativo" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "public"."coupons" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "slug" TEXT;

-- AlterTable
ALTER TABLE "public"."product_variants" DROP COLUMN "cor",
DROP COLUMN "stockId",
ADD COLUMN     "colorId" INTEGER;

-- AlterTable
ALTER TABLE "public"."products" ADD COLUMN     "favoritosCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "vendidos" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "public"."seasons" ADD COLUMN     "ativo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "slug" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "public"."sizes" ADD COLUMN     "slug" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "public"."suppliers" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "slug" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "public"."teams" DROP COLUMN "escudo",
ADD COLUMN     "logo" TEXT;

-- CreateTable
CREATE TABLE "public"."product_tags" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."product_images" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "alt" TEXT,
    "principal" BOOLEAN NOT NULL DEFAULT false,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."colors" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "hex" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "colors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."_ProductToProductTag" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_ProductToProductTag_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_tags_slug_key" ON "public"."product_tags"("slug");

-- CreateIndex
CREATE INDEX "product_images_productId_idx" ON "public"."product_images"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "colors_slug_key" ON "public"."colors"("slug");

-- CreateIndex
CREATE INDEX "_ProductToProductTag_B_index" ON "public"."_ProductToProductTag"("B");

-- CreateIndex
CREATE UNIQUE INDEX "banners_slug_key" ON "public"."banners"("slug");

-- CreateIndex
CREATE INDEX "product_variant_photos_variantId_idx" ON "public"."product_variant_photos"("variantId");

-- CreateIndex
CREATE INDEX "product_variants_colorId_idx" ON "public"."product_variants"("colorId");

-- CreateIndex
CREATE UNIQUE INDEX "seasons_slug_key" ON "public"."seasons"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "sizes_slug_key" ON "public"."sizes"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_slug_key" ON "public"."suppliers"("slug");

-- AddForeignKey
ALTER TABLE "public"."product_variants" ADD CONSTRAINT "product_variants_colorId_fkey" FOREIGN KEY ("colorId") REFERENCES "public"."colors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."product_images" ADD CONSTRAINT "product_images_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ProductToProductTag" ADD CONSTRAINT "_ProductToProductTag_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ProductToProductTag" ADD CONSTRAINT "_ProductToProductTag_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."product_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;
