-- Listes d'appels envoyées par l'entreprise à un commercial (prospects chiffrés), créées dans son outil ou envoyées par email.
-- Réversible : DROP TABLE IF EXISTS "CallList";
CREATE TABLE IF NOT EXISTS "CallList" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "clientId" TEXT NOT NULL REFERENCES "Client"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "deliveredVia" TEXT NOT NULL DEFAULT '',
  "deliveryNote" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "CallList_clientId_idx" ON "CallList"("clientId");
