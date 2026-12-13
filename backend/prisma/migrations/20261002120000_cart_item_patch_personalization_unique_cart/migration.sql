-- AlterTable
ALTER TABLE "public"."cart_items" ADD COLUMN     "patchId" INTEGER,
ADD COLUMN     "personalizacao" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "carts_usuarioId_key" ON "public"."carts"("usuarioId");

-- AddForeignKey
ALTER TABLE "public"."cart_items" ADD CONSTRAINT "cart_items_patchId_fkey" FOREIGN KEY ("patchId") REFERENCES "public"."product_patches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

