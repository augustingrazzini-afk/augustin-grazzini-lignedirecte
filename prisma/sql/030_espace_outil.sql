-- Espace de travail de l'outil d'appel (ex. un espace Minari par client) : range chaque appel chez le bon commercial,
-- quelle que soit la liste. Réversible : ALTER TABLE "Call" DROP COLUMN IF EXISTS "workspace";
ALTER TABLE "Call" ADD COLUMN IF NOT EXISTS "workspace" TEXT NOT NULL DEFAULT '';
