CREATE TABLE "packing_requests" (
    "userId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "noteId" TEXT,
    "itemId" TEXT,
    CONSTRAINT "packing_requests_pkey" PRIMARY KEY ("userId", "tripId", "requestId")
);

CREATE INDEX "packing_requests_tripId_idx" ON "packing_requests"("tripId");
CREATE INDEX "packing_requests_noteId_idx" ON "packing_requests"("noteId");
CREATE INDEX "packing_requests_itemId_idx" ON "packing_requests"("itemId");
ALTER TABLE "packing_requests" ADD CONSTRAINT "packing_requests_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "packing_requests" ADD CONSTRAINT "packing_requests_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "notes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "packing_requests" ADD CONSTRAINT "packing_requests_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "checklist_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
