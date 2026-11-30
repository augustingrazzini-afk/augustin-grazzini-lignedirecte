# RGPD : le dossier de Trustpipe

Document de travail interne, à tenir à jour. Ce n'est pas un avis juridique : à faire relire par un avocat ou un DPO
avant de signer de gros clients. Dernière mise à jour : 30 novembre 2026.

Responsable : Augustin Grazzini (Trustpipe), 93 boulevard Jeanne d'Arc, 13005 Marseille. Contact : bonjour@trustpipe.fr.

## 1. Registre des traitements

### A. Trustpipe est responsable de traitement (ses propres données)

| Traitement | Pourquoi | Base légale | Données | Personnes | Durée | Destinataires |
|---|---|---|---|---|---|---|
| Comptes clients | Fournir le service, assistance | Contrat | Email, nom de l'espace, rôle, dates de connexion | Clients et leurs commerciaux invités | Durée de l'abonnement + 30 jours | Vercel, Supabase, Resend |
| Abonnement et facturation | Encaisser, facturer | Contrat, obligation légale | Formule, statut, identifiants Stripe, factures | Clients | Factures : 10 ans | Stripe |
| Emails de service | Liens de connexion, invitations, récapitulatifs | Contrat | Email | Clients et commerciaux | Durée de l'abonnement | Resend |
| Sécurité et journaux | Prévenir les abus, corriger les pannes | Intérêt légitime | Adresse IP, journaux d'erreurs | Utilisateurs | 12 mois au plus | Vercel, Supabase |
| Avis et demandes d'aide | Améliorer le service, répondre | Intérêt légitime | Email, message | Utilisateurs | Durée de l'abonnement | Resend, Supabase |
| Mesure de fréquentation du site | Compter les visites, sans cookie | Intérêt légitime | Pages vues agrégées, pays | Visiteurs | Agrégé, pas de suivi individuel | Vercel |

### B. Trustpipe est sous-traitant (les données de ses clients)

| Traitement | Pour le compte de | Données | Personnes | Durée | Sous-traitants ultérieurs |
|---|---|---|---|---|---|
| Suivi des appels de prospection | Chaque entreprise cliente | Nom, entreprise, poste, téléphone et email professionnels du prospect ; date, durée, résultat, résumé de l'appel | Prospects, commerciaux | Durée de l'abonnement + 30 jours | Vercel, Supabase |
| Enregistrement et transcription | Chaque entreprise cliente | Enregistrement audio, transcription | Prospects, commerciaux | Enregistrements : 6 mois ; transcriptions : 12 mois | Gladia, Supabase |
| Analyse par IA (résumés, objections, relances, briefs, assistant) | Chaque entreprise cliente | Transcriptions, notes d'appel | Prospects, commerciaux | Résultats gardés pendant l'abonnement | Anthropic |
| Suivi de l'activité des commerciaux | Chaque entreprise cliente | Nombre d'appels, rendez-vous, taux de décroché | Commerciaux (salariés, freelances, agences) | Durée de l'abonnement + 30 jours | Vercel, Supabase |
| Connecteur Claude | Chaque entreprise cliente (formule Premium) | Relances, historique d'un prospect | Prospects | Selon le compte Claude du client | Anthropic (compte du client) |

Mesures de sécurité : connexions chiffrées, accès aux outils chiffrés (AES-256-GCM), téléphone et email des prospects
chiffrés en base, cloisonnement par entreprise et par commercial, base hébergée à Paris, mots de passe stockés sous forme d'empreinte.

Transferts hors Union européenne : Vercel, Stripe, Resend et Anthropic (États-Unis), encadrés par les clauses
contractuelles types et le Data Privacy Framework.

## 2. Contrats de protection des données à accepter chez chaque prestataire

À faire une fois par Gus, connecté à chaque compte. Cocher et noter la date.

| Prestataire | Où | Fait le |
|---|---|---|
| Vercel | Le « DPA » est inclus dans les conditions ; à télécharger depuis la page légale de Vercel | |
| Supabase | Tableau de bord, rubrique légale de l'organisation : demander et signer le DPA | |
| Stripe | Inclus dans le contrat de services Stripe (rien à signer, garder une copie) | |
| Resend | DPA inclus dans les conditions (garder une copie) | |
| Anthropic | DPA inclus dans les conditions commerciales de l'API (garder une copie) | |
| Gladia | Demander le DPA au support ou le télécharger depuis leur site | |

## 3. Ce que les clients doivent faire (écrit à l'article 10 des CGV)

- Prévenir chaque personne appelée que l'appel est enregistré, et lui permettre de refuser.
- Informer leurs commerciaux que leurs appels sont suivis dans Trustpipe, avant de les y ajouter ; consulter le CSE s'il y en a un.
- Respecter les règles de la prospection entre professionnels (droit de dire « ne me rappelez plus »).

## 4. En cas de fuite ou de perte de données

1. Le jour même : couper l'accès en cause (clé, compte, lien), noter l'heure, ce qui s'est passé et quelles données sont touchées.
2. Sous 48 heures : prévenir par email chaque entreprise cliente concernée (nature de l'incident, données, mesures prises).
   C'est l'engagement écrit dans les CGV ; le client a ensuite 72 heures pour prévenir la CNIL.
3. Sous 72 heures : si ce sont les données de comptes Trustpipe (partie A du registre) et qu'il y a un risque pour les
   personnes, déclarer l'incident à la CNIL sur cnil.fr (téléservice de notification de violation).
4. Garder une trace écrite de chaque incident, même sans gravité, dans le tableau ci-dessous.

| Date | Ce qui s'est passé | Données touchées | Qui a été prévenu, quand | Correction |
|---|---|---|---|---|
| | | | | |

## 5. Demandes des personnes (accès, suppression, opposition)

- Un client ou un commercial : répondre sous un mois depuis bonjour@trustpipe.fr.
- Un prospect : le renvoyer vers l'entreprise qui l'a appelé, et aider cette entreprise à répondre (export ou suppression).

## 6. Pas nécessaire pour l'instant

- Pas de DPO obligatoire, pas de déclaration préalable à la CNIL.
- Une analyse d'impact (AIPD) deviendra à étudier si Trustpipe traite des enregistrements à grande échelle.
