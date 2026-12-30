ALTER TABLE "users" ADD COLUMN "lastTripId" TEXT;

CREATE INDEX "users_lastTripId_idx" ON "users"("lastTripId");

ALTER TABLE "users" ADD CONSTRAINT "users_lastTripId_fkey"
  FOREIGN KEY ("lastTripId") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;
