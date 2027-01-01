-- Grades de tamanhos (adulto e infantil), tipo do produto e adicional de
-- preço por tamanho. Somente acrescenta: nada é apagado.

-- AlterEnum (o enum já existia, sem uso desde 20260805215945)
ALTER TYPE "public"."ProductType" ADD VALUE 'KIT_INFANTIL';

-- CreateEnum
CREATE TYPE "public"."SizeGrade" AS ENUM ('ADULTO', 'INFANTIL');

-- AlterTable: produtos atuais ficam sem tipo (grade adulto)
ALTER TABLE "public"."products" ADD COLUMN     "tipo" "public"."ProductType";

-- AlterTable: tamanhos atuais ficam na grade adulto
ALTER TABLE "public"."sizes" ADD COLUMN     "grade" "public"."SizeGrade" NOT NULL DEFAULT 'ADULTO',
ADD COLUMN     "especial" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "adicional" DECIMAL(10,2);

-- Mantém os preços atuais: a regra antiga cobrava o adicional padrão dos
-- tamanhos com ordem acima de 5
UPDATE "public"."sizes" SET "especial" = true WHERE "ordem" > 5;

-- O nome passa a ser único por grade
DROP INDEX "public"."sizes_nome_key";

CREATE UNIQUE INDEX "sizes_grade_nome_key" ON "public"."sizes"("grade", "nome");
