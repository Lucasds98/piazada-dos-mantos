-- CreateEnum
CREATE TYPE "public"."PerfilUsuario" AS ENUM ('ADMIN', 'CUSTOMER');

-- CreateEnum
CREATE TYPE "public"."ProviderUsuario" AS ENUM ('LOCAL', 'GOOGLE');

-- AlterTable
ALTER TABLE "public"."usuarios" ADD COLUMN     "ativo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "cpf" TEXT,
ADD COLUMN     "perfil" "public"."PerfilUsuario" NOT NULL DEFAULT 'CUSTOMER',
ADD COLUMN     "provider" "public"."ProviderUsuario" NOT NULL DEFAULT 'LOCAL',
ADD COLUMN     "telefone" TEXT,
ADD COLUMN     "ultimoLogin" TIMESTAMP(3);
