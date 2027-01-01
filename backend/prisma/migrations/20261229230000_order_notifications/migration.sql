-- CreateEnum
CREATE TYPE "public"."OrderNotificationStatus" AS ENUM ('PENDENTE', 'ENVIANDO', 'ENVIADO', 'FALHA', 'INCERTO');

-- CreateEnum
CREATE TYPE "public"."OrderNotificationOrigin" AS ENUM ('AUTOMATICA', 'MANUAL');

-- CreateEnum
CREATE TYPE "public"."OrderNotificationAttemptResult" AS ENUM ('AGUARDANDO', 'EM_ANDAMENTO', 'ENVIADO', 'FALHA_TEMPORARIA', 'FALHA_DEFINITIVA', 'INCERTO');

-- CreateTable
CREATE TABLE "public"."order_notifications" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "conteudo" JSONB NOT NULL,
    "status" "public"."OrderNotificationStatus" NOT NULL DEFAULT 'PENDENTE',
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "proximaTentativaEm" TIMESTAMP(3),
    "reservadoEm" TIMESTAMP(3),
    "enviadoEm" TIMESTAMP(3),
    "erroCodigo" TEXT,
    "erro" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."order_notification_attempts" (
    "id" SERIAL NOT NULL,
    "notificationId" INTEGER NOT NULL,
    "origem" "public"."OrderNotificationOrigin" NOT NULL,
    "usuario" TEXT,
    "resultado" "public"."OrderNotificationAttemptResult" NOT NULL,
    "erroCodigo" TEXT,
    "erro" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalizadaEm" TIMESTAMP(3),

    CONSTRAINT "order_notification_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_notifications_orderId_key" ON "public"."order_notifications"("orderId");

-- CreateIndex
CREATE INDEX "order_notifications_status_proximaTentativaEm_idx" ON "public"."order_notifications"("status", "proximaTentativaEm");

-- CreateIndex
CREATE INDEX "order_notification_attempts_notificationId_idx" ON "public"."order_notification_attempts"("notificationId");

-- AddForeignKey
ALTER TABLE "public"."order_notifications" ADD CONSTRAINT "order_notifications_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."order_notification_attempts" ADD CONSTRAINT "order_notification_attempts_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "public"."order_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

