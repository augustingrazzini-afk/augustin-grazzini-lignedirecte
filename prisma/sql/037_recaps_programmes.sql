-- Récaps programmés : envoi par email à un client, avec choix des chiffres, des appelants et des listes.
-- Réversible : DROP TABLE IF EXISTS "RecapSchedule";
CREATE TABLE IF NOT EXISTS "RecapSchedule" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "emails" TEXT NOT NULL,
  "frequency" TEXT NOT NULL DEFAULT 'daily',
  "weekday" INTEGER NOT NULL DEFAULT 0,
  "stats" TEXT[] NOT NULL DEFAULT '{}',
  "reps" TEXT[] NOT NULL DEFAULT '{}',
  "lists" TEXT[] NOT NULL DEFAULT '{}',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "lastSentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RecapSchedule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RecapSchedule_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "RecapSchedule_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "RecapSchedule_clientId_idx" ON "RecapSchedule"("clientId");
