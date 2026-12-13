/*
  Warnings:

  - You are about to drop the column `alt` on the `product_images` table. All the data in the column will be lost.
  - You are about to drop the column `principal` on the `product_images` table. All the data in the column will be lost.
  - You are about to drop the column `updatedAt` on the `product_images` table. All the data in the column will be lost.
  - You are about to drop the column `url` on the `product_images` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[folder]` on the table `products` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `fileName` to the `product_images` table without a default value. This is not possible if the table is not empty.
  - Added the required column `folder` to the `products` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "public"."product_images" DROP COLUMN "alt",
DROP COLUMN "principal",
DROP COLUMN "updatedAt",
DROP COLUMN "url",
ADD COLUMN     "fileName" TEXT NOT NULL,
ALTER COLUMN "ordem" DROP DEFAULT;

-- AlterTable
ALTER TABLE "public"."products" ADD COLUMN     "folder" TEXT NOT NULL,
ADD COLUMN     "imageCount" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "products_folder_key" ON "public"."products"("folder");
