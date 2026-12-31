CREATE TYPE "ActivityOperation" AS ENUM ('SINGLE', 'BATCH');

CREATE TABLE "trip_requests" (
    "userId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "tripId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trip_requests_pkey" PRIMARY KEY ("userId", "requestId")
);

CREATE TABLE "activity_requests" (
    "userId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "operation" "ActivityOperation" NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "activityId" TEXT,
    "activityIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "activity_requests_pkey" PRIMARY KEY ("userId", "tripId", "requestId")
);

CREATE INDEX "trip_requests_tripId_idx" ON "trip_requests"("tripId");
CREATE INDEX "activity_requests_tripId_idx" ON "activity_requests"("tripId");
CREATE INDEX "activity_requests_activityId_idx" ON "activity_requests"("activityId");
ALTER TABLE "trip_requests" ADD CONSTRAINT "trip_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_requests" ADD CONSTRAINT "trip_requests_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "activity_requests" ADD CONSTRAINT "activity_requests_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "activity_requests" ADD CONSTRAINT "activity_requests_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
