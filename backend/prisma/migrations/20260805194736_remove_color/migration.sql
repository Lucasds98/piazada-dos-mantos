/*
  Warnings:

  - You are about to drop the column `colorId` on the `product_variants` table. All the data in the column will be lost.
  - You are about to drop the `colors` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "public"."product_variants" DROP CONSTRAINT "product_variants_colorId_fkey";

-- DropIndex
DROP INDEX "public"."product_variants_colorId_idx";

-- AlterTable
ALTER TABLE "public"."product_variants" DROP COLUMN "colorId";

-- DropTable
DROP TABLE "public"."colors";
