CREATE TABLE "settlement_requests" (
    "userId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "settlementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlement_requests_pkey" PRIMARY KEY ("userId", "tripId", "requestId")
);

CREATE INDEX "settlement_requests_tripId_idx" ON "settlement_requests"("tripId");
CREATE INDEX "settlement_requests_settlementId_idx" ON "settlement_requests"("settlementId");
ALTER TABLE "settlement_requests" ADD CONSTRAINT "settlement_requests_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "settlement_requests" ADD CONSTRAINT "settlement_requests_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "settlement_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;
