-- Contador diário das consultas pagas de rota (Google Routes), da loja inteira.
-- Uma linha por dia do fuso America/Los_Angeles; nenhum dado de cliente.

-- CreateTable
CREATE TABLE "shipping_route_usage" (
    "dia" DATE NOT NULL,
    "cotacoes" INTEGER NOT NULL DEFAULT 0,
    "pedidos" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipping_route_usage_pkey" PRIMARY KEY ("dia"),
    -- O Prisma não representa CHECK: mudar os limites em
    -- shipping-daily-quota.service.ts exige outra migration
    CONSTRAINT "shipping_route_usage_limites" CHECK (
        "cotacoes" BETWEEN 0 AND 20
        AND "pedidos" >= 0
        AND "cotacoes" + "pedidos" <= 25
    )
);
