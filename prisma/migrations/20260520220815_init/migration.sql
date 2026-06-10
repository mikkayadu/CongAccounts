-- CreateEnum
CREATE TYPE "ExpenditureType" AS ENUM ('CONGREGATION', 'WW_FORWARD', 'BANK_CHARGE');

-- CreateTable
CREATE TABLE "collections" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "wwAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "lcAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "monthYear" TEXT NOT NULL,
    "isPrevMonth" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deposits" (
    "id" TEXT NOT NULL,
    "depositDate" DATE NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "monthYear" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deposits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deposit_items" (
    "id" TEXT NOT NULL,
    "depositId" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,

    CONSTRAINT "deposit_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenditures" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "description" TEXT NOT NULL,
    "type" "ExpenditureType" NOT NULL,
    "monthYear" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expenditures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "months" (
    "id" TEXT NOT NULL,
    "monthYear" TEXT NOT NULL,
    "openingBalance" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "wwBoxesCollected" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "resolvedDonation" DECIMAL(10,2) NOT NULL DEFAULT 588,
    "prevMonthWwBoxes" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "prevMonthResolved" DECIMAL(10,2) NOT NULL DEFAULT 588,
    "bankStatementUploaded" BOOLEAN NOT NULL DEFAULT false,
    "closingBalance" DECIMAL(10,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "months_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "deposit_items_depositId_collectionId_key" ON "deposit_items"("depositId", "collectionId");

-- CreateIndex
CREATE UNIQUE INDEX "months_monthYear_key" ON "months"("monthYear");

-- AddForeignKey
ALTER TABLE "deposit_items" ADD CONSTRAINT "deposit_items_depositId_fkey" FOREIGN KEY ("depositId") REFERENCES "deposits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_items" ADD CONSTRAINT "deposit_items_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
