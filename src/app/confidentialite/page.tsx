import { LegalPage, V } from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";
import { AudienceOptOut } from "@/components/client/AudienceOptOut";

export const metadata = { title: "Confidentialité et cookies" };
export default function Page() {
  const L = LEGAL;
  return (
    <LegalPage title="Politique de confidentialité et de cookies">
      <p>Cette politique explique quelles données personnelles {L.brand} traite, pourquoi, combien de temps, et comment exercer vos droits (règlement (UE) 2016/679, « RGPD », et loi Informatique et Libertés).</p>

      <h2>1. Qui est responsable ?</h2>
      <p><b>Pour les données de votre compte</b> (votre email, votre espace, votre abonnement) : <V v={L.company} />, <V v={L.address} />, est responsable de traitement. Contact : <V v={L.email} />.</p>
      <p><b>Pour les données de prospection</b> que vous faites traiter par le service (prospects, appels, enregistrements, transcriptions) : <b>vous êtes responsable de traitement</b> et {L.brand} agit comme sous-traitant, selon l&apos;article 10 des <a href="/cgv">conditions générales</a>. Les prospects qui souhaitent exercer leurs droits doivent s&apos;adresser à l&apos;entreprise qui les a contactés ; nous l&apos;aidons à y répondre.</p>
      <p><b>Enregistrement des appels et suivi des commerciaux</b> : c&apos;est l&apos;entreprise utilisatrice qui décide d&apos;enregistrer ses appels. Elle doit prévenir la personne appelée que l&apos;appel est enregistré, et informer ses commerciaux que leur activité est suivie dans {L.brand} (article 10 des <a href="/cgv">conditions générales</a>).</p>

      <h2>2. Données traitées</h2>
      <ul>
        <li><b>Compte</b> : adresse email, nom de votre espace, rôle, date de connexion.</li>
        <li><b>Abonnement</b> : formule, statut, identifiants Stripe. Les données de carte bancaire sont traitées uniquement par Stripe et ne nous sont jamais transmises.</li>
        <li><b>Outils connectés</b> : clés d&apos;accès à vos outils, conservées chiffrées (AES-256-GCM) et jamais affichées.</li>
        <li><b>Données de prospection</b> : nom, prénom, entreprise, poste, téléphone et email professionnels des prospects ; date, durée, résultat, résumé, transcription et enregistrement des appels ; événements et réponses des campagnes email et LinkedIn. Le téléphone et l&apos;email des prospects sont chiffrés dans la base et ne sont visibles que par l&apos;entreprise et le commercial concerné.</li>
        <li><b>Journaux techniques</b> : adresse IP et données de connexion, pour la sécurité et le bon fonctionnement.</li>
      </ul>

      <h2>3. Finalités et bases légales</h2>
      <ul>
        <li>Fournir le service, l&apos;assistance et la facturation : <b>exécution du contrat</b>.</li>
        <li>Sécurité, prévention des abus, journaux techniques : <b>intérêt légitime</b>.</li>
        <li>Obligations comptables et fiscales : <b>obligation légale</b>.</li>
        <li>Emails de service (connexion, récapitulatif des relances, que vous pouvez désactiver) : <b>exécution du contrat</b>.</li>
      </ul>
      <p>Nous n&apos;utilisons pas vos données ni celles de vos prospects pour de la publicité, et nous ne les vendons pas.</p>

      <h2>4. Intelligence artificielle</h2>
      <p>Les transcriptions et réponses sont envoyées à Anthropic (modèles Claude) uniquement pour produire les résumés, objections, relances, briefs et réponses de l&apos;assistant demandés. Selon les conditions commerciales d&apos;Anthropic, ces données ne servent pas à entraîner ses modèles.</p>

      <h2>5. Destinataires et sous-traitants</h2>
      <table>
        <thead><tr><th>Prestataire</th><th>Rôle</th><th>Localisation</th></tr></thead>
        <tbody>{L.processors.map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.role}</td><td>{p.where}</td></tr>)}</tbody>
      </table>
      <p>Les transferts hors de l&apos;Union européenne sont encadrés par les clauses contractuelles types de la Commission européenne et, le cas échéant, le cadre de protection des données UE–États-Unis (Data Privacy Framework).</p>

      <h2>6. Durées de conservation</h2>
      <ul>
        <li>Compte et données de prospection : pendant l&apos;abonnement, puis suppression 30 jours après la fin du contrat (délai permettant l&apos;export).</li>
        <li>Enregistrements d&apos;appels : 6 mois au plus. Transcriptions : 12 mois au plus. Les résumés et statistiques sont conservés pendant l&apos;abonnement.</li>
        <li>Opposition d&apos;un prospect (« ne plus me contacter ») : conservée pour ne plus proposer de relance.</li>
        <li>Liens de connexion : 30 minutes de validité, supprimés au plus tard 24 heures après expiration.</li>
        <li>Session : 30 jours.</li>
        <li>Factures : 10 ans (obligation légale).</li>
        <li>Journaux techniques : 12 mois au plus.</li>
      </ul>

      <h2>7. Sécurité</h2>
      <p>En cas de violation de données, nous prévenons les entreprises concernées au plus tard 48 heures après en avoir eu connaissance, et la CNIL sous 72 heures lorsque nous sommes responsables de traitement.</p>
      <p>Connexions chiffrées (HTTPS), identifiants des outils chiffrés, cloisonnement strict des données par entreprise et par commercial, connexion par mot de passe (stocké sous forme d'empreinte) ou par lien à usage unique, base de données hébergée dans l&apos;UE avec un accès dédié à l&apos;application.</p>

      <h2>8. Vos droits</h2>
      <p>Vous disposez des droits d&apos;accès, de rectification, d&apos;effacement, de limitation, d&apos;opposition et de portabilité, ainsi que du droit de définir des directives sur le sort de vos données après votre décès. Écrivez à <V v={L.email} />. Nous répondons sous un mois. Vous pouvez aussi saisir la CNIL (cnil.fr).</p>

      <h2>9. Cookies</h2>
      <p>{L.brand} utilise <b>deux cookies</b>, tous deux déposés par {L.brand} lui-même (aucun cookie de publicité ni de réseau social, et les polices sont hébergées sur nos serveurs) :</p>
      <ul>
        <li><code>cockpit_session</code> vous garde connecté (30 jours, sécurisé, inaccessible au JavaScript). Il est strictement nécessaire au service.</li>
        <li><code>tp_vid</code> sert uniquement à la <b>mesure d&apos;audience</b> du site public : un identifiant tiré au hasard qui permet de compter les visiteurs, les pages vues, les pages par visite, le site de provenance, le pays et le type d&apos;appareil. Il dure 13 mois au plus et n&apos;est pas prolongé à chaque visite. Votre adresse IP n&apos;est pas conservée, la mesure n&apos;est jamais reliée à un compte ni partagée, et les données sont supprimées au bout de 25 mois. Elle ne concerne pas l&apos;application ni les liens de suivi.</li>
      </ul>
      <p>Ces deux cookies sont dispensés de consentement (article 82 de la loi Informatique et Libertés et lignes directrices de la CNIL sur la mesure d&apos;audience). Le bandeau affiché à votre arrivée sur le site est une information. Vous pouvez à tout moment refuser la mesure d&apos;audience sur ce navigateur : <AudienceOptOut /></p>

      <p>La fréquentation est aussi comptée par Vercel Web Analytics, <b>sans cookie</b> et sans identifiant persistant, de façon agrégée (pages vues, pays, site de provenance).</p>

      <h2>10. Modifications</h2>
      <p>Cette politique peut évoluer ; la date de mise à jour figure en haut de la page. En cas de changement important, les utilisateurs sont prévenus par email.</p>
    </LegalPage>
  );
}
