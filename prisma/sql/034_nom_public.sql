-- Nom affiché au client sur le lien de suivi (sinon le nom de la fiche) : la fiche peut s'appeler « KBB – Lionel »
-- dans l'espace de l'entreprise et « Lionel Mathis » sur le lien envoyé au client.
-- Réversible : ALTER TABLE "Client" DROP COLUMN IF EXISTS "publicName";
ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "publicName" TEXT NOT NULL DEFAULT '';
