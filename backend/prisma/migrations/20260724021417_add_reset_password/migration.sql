-- AlterTable
ALTER TABLE "public"."usuarios" ADD COLUMN     "resetPasswordExpires" TIMESTAMP(3),
ADD COLUMN     "resetPasswordToken" TEXT;
