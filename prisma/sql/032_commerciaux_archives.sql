-- Espace brouillon : un commercial (ou un client mal rangé) archivé disparaît des écrans, ses appels et règles restent.
-- Réversible : ALTER TABLE "Client" DROP COLUMN IF EXISTS "archivedAt";
ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
