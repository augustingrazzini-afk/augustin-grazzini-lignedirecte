-- Rendez-vous détectés dans la conversation : date de la vérification (chaque appel n'est lu qu'une fois).
-- Réversible : ALTER TABLE "Call" DROP COLUMN IF EXISTS "meetingCheckedAt";
ALTER TABLE "Call" ADD COLUMN IF NOT EXISTS "meetingCheckedAt" TIMESTAMP(3);
