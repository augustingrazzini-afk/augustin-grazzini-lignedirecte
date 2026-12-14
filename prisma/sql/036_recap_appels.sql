-- Récap quotidien des appels par email : adresses choisies pour l'espace et pour chaque fiche client.
-- Réversible : ALTER TABLE "Organization" DROP COLUMN IF EXISTS "recapEmails"; ALTER TABLE "Client" DROP COLUMN IF EXISTS "recapEmails";
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "recapEmails" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "recapEmails" TEXT NOT NULL DEFAULT '';
