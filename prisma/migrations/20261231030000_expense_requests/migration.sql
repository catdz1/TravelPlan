CREATE TYPE "ExpenseRequestStatus" AS ENUM ('CREATED', 'SUPERSEDED');

CREATE TABLE "expense_requests" (
    "userId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "status" "ExpenseRequestStatus" NOT NULL,
    "expenseId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_requests_pkey" PRIMARY KEY ("userId", "tripId", "requestId")
);

CREATE INDEX "expense_requests_tripId_idx" ON "expense_requests"("tripId");
CREATE INDEX "expense_requests_expenseId_idx" ON "expense_requests"("expenseId");
ALTER TABLE "expense_requests" ADD CONSTRAINT "expense_requests_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "expense_requests" ADD CONSTRAINT "expense_requests_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "expenses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
