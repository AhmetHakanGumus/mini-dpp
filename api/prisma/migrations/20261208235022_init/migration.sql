-- CreateTable
CREATE TABLE "ProductModel" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "gtin" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cottonPercent" TEXT NOT NULL,
    "elastanePercent" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Batch" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "productModelId" INTEGER NOT NULL,
    "batchNo" TEXT NOT NULL,
    "productionPlace" TEXT NOT NULL,
    "carbonKgCo2e" TEXT NOT NULL,
    CONSTRAINT "Batch_productModelId_fkey" FOREIGN KEY ("productModelId") REFERENCES "ProductModel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProductVersion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "productModelId" INTEGER NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "snapshotJson" TEXT NOT NULL,
    CONSTRAINT "ProductVersion_productModelId_fkey" FOREIGN KEY ("productModelId") REFERENCES "ProductModel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductModel_gtin_key" ON "ProductModel"("gtin");

-- CreateIndex
CREATE UNIQUE INDEX "Batch_productModelId_batchNo_key" ON "Batch"("productModelId", "batchNo");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVersion_productModelId_versionNumber_key" ON "ProductVersion"("productModelId", "versionNumber");
