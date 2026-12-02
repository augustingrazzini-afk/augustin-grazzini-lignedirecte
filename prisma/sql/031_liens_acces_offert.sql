-- Liens d'accès offert : un lien par client, utilisable une fois, qui ouvre un espace sans paiement.
-- Réversible : DROP TABLE IF EXISTS "AccessLink";
CREATE TABLE IF NOT EXISTS "AccessLink" (
  "id" TEXT PRIMARY KEY,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL DEFAULT '',
  "plan" TEXT NOT NULL DEFAULT 'premium',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "usedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "orgId" TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS "AccessLink_code_key" ON "AccessLink"("code");
