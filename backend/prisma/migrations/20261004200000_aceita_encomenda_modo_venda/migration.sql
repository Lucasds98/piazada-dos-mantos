-- Modo de venda por tamanho: "aceita encomenda" no ProductVariantSize e o
-- modo de cada linha de venda (carrinho e pedido). Nada é removido:
-- ProductVariant.disponibilidade continua existindo (legado) nesta etapa.

-- AlterTable
ALTER TABLE "public"."product_variant_sizes" ADD COLUMN     "aceitaEncomenda" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "public"."cart_items" ADD COLUMN     "modoVenda" "public"."ProductAvailability" NOT NULL DEFAULT 'PRONTA_ENTREGA';

-- AlterTable
ALTER TABLE "public"."order_items" ADD COLUMN     "modoVenda" "public"."ProductAvailability" NOT NULL DEFAULT 'PRONTA_ENTREGA';

-- Backfill: tamanhos de versões sob encomenda aceitam encomenda
-- (PRONTA_ENTREGA → false, que já é o padrão)
UPDATE "public"."product_variant_sizes" AS vs
SET "aceitaEncomenda" = true
FROM "public"."product_variants" AS v
WHERE v."id" = vs."variantId"
  AND v."disponibilidade" = 'SOB_ENCOMENDA';

-- Backfill: linhas de carrinho existentes seguem a disponibilidade da versão
UPDATE "public"."cart_items" AS ci
SET "modoVenda" = v."disponibilidade"
FROM "public"."product_variants" AS v
WHERE v."id" = ci."variantId";

-- Backfill: itens de pedido existentes — o prazo só era gravado para
-- versões sob encomenda no momento da compra
UPDATE "public"."order_items"
SET "modoVenda" = 'SOB_ENCOMENDA'
WHERE "prazoDias" IS NOT NULL;
