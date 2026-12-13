/*
  Warnings:

  - You are about to drop the column `ativo` on the `product_variants` table. All the data in the column will be lost.
  - You are about to drop the column `genero` on the `product_variants` table. All the data in the column will be lost.
  - You are about to drop the column `manga` on the `product_variants` table. All the data in the column will be lost.
  - You are about to drop the column `modelo` on the `product_variants` table. All the data in the column will be lost.
  - You are about to drop the column `peso` on the `product_variants` table. All the data in the column will be lost.
  - You are about to drop the column `precoPromocional` on the `product_variants` table. All the data in the column will be lost.
  - You are about to drop the column `tipo` on the `product_variants` table. All the data in the column will be lost.
  - You are about to drop the column `favoritosCount` on the `products` table. All the data in the column will be lost.
  - You are about to drop the column `vendidos` on the `products` table. All the data in the column will be lost.
  - You are about to drop the column `views` on the `products` table. All the data in the column will be lost.
  - You are about to drop the column `minimo` on the `stocks` table. All the data in the column will be lost.
  - You are about to drop the column `productSizeId` on the `stocks` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[variantSizeId]` on the table `stocks` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `updatedAt` to the `product_images` table without a default value. This is not possible if the table is not empty.
  - Made the column `nome` on table `product_variants` required. This step will fail if there are existing NULL values in that column.
  - Added the required column `variantSizeId` to the `stocks` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "public"."product_variants" DROP CONSTRAINT "product_variants_productId_fkey";

-- DropForeignKey
ALTER TABLE "public"."stocks" DROP CONSTRAINT "stocks_productSizeId_fkey";

-- DropIndex
DROP INDEX "public"."product_images_productId_idx";

-- DropIndex
DROP INDEX "public"."products_brandId_idx";

-- DropIndex
DROP INDEX "public"."products_categoryId_idx";

-- DropIndex
DROP INDEX "public"."products_seasonId_idx";

-- DropIndex
DROP INDEX "public"."products_sku_key";

-- DropIndex
DROP INDEX "public"."products_slug_idx";

-- DropIndex
DROP INDEX "public"."products_teamId_idx";

-- DropIndex
DROP INDEX "public"."stocks_productSizeId_idx";

-- DropIndex
DROP INDEX "public"."stocks_productSizeId_key";

-- AlterTable
ALTER TABLE "public"."product_images" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "public"."product_variants" DROP COLUMN "ativo",
DROP COLUMN "genero",
DROP COLUMN "manga",
DROP COLUMN "modelo",
DROP COLUMN "peso",
DROP COLUMN "precoPromocional",
DROP COLUMN "tipo",
ALTER COLUMN "nome" SET NOT NULL,
ALTER COLUMN "sku" DROP NOT NULL,
ALTER COLUMN "preco" DROP NOT NULL;

-- AlterTable
ALTER TABLE "public"."products" DROP COLUMN "favoritosCount",
DROP COLUMN "vendidos",
DROP COLUMN "views";

-- AlterTable
ALTER TABLE "public"."stocks" DROP COLUMN "minimo",
DROP COLUMN "productSizeId",
ADD COLUMN     "variantSizeId" INTEGER NOT NULL;

-- CreateTable
CREATE TABLE "public"."variant_images" (
    "id" SERIAL NOT NULL,
    "variantId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "principal" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "variant_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stocks_variantSizeId_key" ON "public"."stocks"("variantSizeId");

-- AddForeignKey
ALTER TABLE "public"."product_variants" ADD CONSTRAINT "product_variants_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."variant_images" ADD CONSTRAINT "variant_images_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "public"."product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."stocks" ADD CONSTRAINT "stocks_variantSizeId_fkey" FOREIGN KEY ("variantSizeId") REFERENCES "public"."product_variant_sizes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
