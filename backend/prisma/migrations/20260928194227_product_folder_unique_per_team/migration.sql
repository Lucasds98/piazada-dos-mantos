-- DropIndex
DROP INDEX "public"."products_folder_key";

-- CreateIndex
CREATE UNIQUE INDEX "products_teamId_folder_key" ON "public"."products"("teamId", "folder");

