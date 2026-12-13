-- CreateEnum
CREATE TYPE "public"."TrackingEvent" AS ENUM ('COMPRA_CONFIRMADA', 'VALIDACAO_FORNECEDOR', 'VALIDACAO_FORNECEDOR_CONFIRMADA', 'EM_PRODUCAO', 'DESPACHADO', 'CHEGOU_BRASIL', 'EM_CURITIBA', 'SAIU_PARA_ENTREGA', 'ENTREGUE');

-- AlterTable
ALTER TABLE "public"."orders" ADD COLUMN     "codigoAcompanhamento" TEXT;

-- CreateTable
CREATE TABLE "public"."order_tracking_events" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "evento" "public"."TrackingEvent" NOT NULL,
    "observacao" TEXT,
    "registradoPor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_tracking_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_tracking_events_orderId_evento_key" ON "public"."order_tracking_events"("orderId", "evento");

-- CreateIndex
CREATE UNIQUE INDEX "orders_codigoAcompanhamento_key" ON "public"."orders"("codigoAcompanhamento");

-- AddForeignKey
ALTER TABLE "public"."order_tracking_events" ADD CONSTRAINT "order_tracking_events_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

