-- Mesure d'audience du site public : une ligne par page vue (cookie propre au site, sans IP).
-- Réversible : DROP TABLE IF EXISTS "PageView";
CREATE TABLE IF NOT EXISTS "PageView" (
  "id" TEXT NOT NULL,
  "visitorId" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL DEFAULT '',
  "path" TEXT NOT NULL,
  "referrer" TEXT NOT NULL DEFAULT '',
  "source" TEXT NOT NULL DEFAULT '',
  "medium" TEXT NOT NULL DEFAULT '',
  "campaign" TEXT NOT NULL DEFAULT '',
  "country" TEXT NOT NULL DEFAULT '',
  "device" TEXT NOT NULL DEFAULT '',
  "browser" TEXT NOT NULL DEFAULT '',
  "newVisitor" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PageView_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PageView_createdAt_idx" ON "PageView"("createdAt");
CREATE INDEX IF NOT EXISTS "PageView_visitorId_idx" ON "PageView"("visitorId");
