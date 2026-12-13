-- DropForeignKey
ALTER TABLE "public"."orders" DROP CONSTRAINT "orders_enderecoId_fkey";

-- AlterTable
ALTER TABLE "public"."order_items" ADD COLUMN     "nomePatch" TEXT,
ADD COLUMN     "patchId" INTEGER,
ADD COLUMN     "personalizacao" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "prazoDias" INTEGER,
ADD COLUMN     "precoPatch" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "public"."orders" ADD COLUMN     "entregaBairro" TEXT,
ADD COLUMN     "entregaCep" TEXT,
ADD COLUMN     "entregaCidade" TEXT,
ADD COLUMN     "entregaComplemento" TEXT,
ADD COLUMN     "entregaCpf" TEXT,
ADD COLUMN     "entregaDestinatario" TEXT,
ADD COLUMN     "entregaEndereco" TEXT,
ADD COLUMN     "entregaEstado" TEXT,
ADD COLUMN     "entregaNumero" TEXT,
ADD COLUMN     "entregaPais" TEXT,
ADD COLUMN     "entregaTelefone" TEXT,
ALTER COLUMN "enderecoId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "public"."orders" ADD CONSTRAINT "orders_enderecoId_fkey" FOREIGN KEY ("enderecoId") REFERENCES "public"."addresses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."order_items" ADD CONSTRAINT "order_items_patchId_fkey" FOREIGN KEY ("patchId") REFERENCES "public"."product_patches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

