CREATE TYPE "PlaceDataStatus" AS ENUM ('DEMO', 'REFERENCE', 'VERIFIED');

ALTER TABLE "places"
    ADD COLUMN "dataStatus" "PlaceDataStatus" NOT NULL DEFAULT 'DEMO',
    ADD COLUMN "sourceName" TEXT,
    ADD COLUMN "sourceUrl" TEXT,
    ADD COLUMN "sourceUpdatedAt" TIMESTAMP(3),
    ADD COLUMN "imageAttribution" TEXT,
    ALTER COLUMN "rating" DROP NOT NULL,
    ALTER COLUMN "reviewCount" DROP NOT NULL,
    ALTER COLUMN "openHours" DROP NOT NULL,
    ALTER COLUMN "ticketPrice" DROP NOT NULL;

ALTER TABLE "reviews" ADD COLUMN "isSample" BOOLEAN NOT NULL DEFAULT false;

UPDATE "reviews" SET "isSample" = true
WHERE "userId" IS NULL AND "id" IN ('rev-1', 'rev-2', 'rev-3', 'rev-4', 'rev-5');
