import { LegalPage, V } from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";
import { PLANS, euros, PLAN_PRICES } from "@/lib/billing";

export const metadata = { title: "Conditions générales" };
export default function Page() {
  const L = LEGAL;
  return (
    <LegalPage title="Conditions générales de vente et d'utilisation">
      <h2>1. Objet</h2>
      <p>Les présentes conditions régissent l&apos;accès et l&apos;utilisation du service {L.brand} (le « Service »), édité par <V v={L.company} /> (l&apos;« Éditeur »). Le Service permet à une entreprise de centraliser les appels de prospection de ses commerciaux (salariés, freelances ou agences), issus des outils d&apos;appel qu&apos;ils connectent, et de les analyser.</p>
      <h2>2. Clients concernés</h2>
      <p>Le Service est réservé aux professionnels (entreprises et leurs commerciaux, salariés ou prestataires) agissant dans le cadre de leur activité. Le droit de rétractation du Code de la consommation ne s&apos;applique pas.</p>
      <h2>3. Compte et accès</h2>
      <p>La connexion se fait par lien envoyé par email. L&apos;utilisateur est responsable de l&apos;accès à sa boîte email et des personnes qu&apos;il invite (dirigeants, managers, commerciaux). Chaque commercial invité n&apos;accède qu&apos;à ses propres appels. Un lien de lecture seule, quand il existe, donne accès sans compte aux appels concernés : l&apos;utilisateur le partage sous sa responsabilité et peut le désactiver à tout moment.</p>
      <h2>4. Souscription</h2>
      <p>L&apos;accès à Trustpipe démarre avec la souscription d&apos;une formule : la carte bancaire est enregistrée sur Stripe à la souscription, qui ouvre une période d&apos;essai de 7 jours. Aucun montant n&apos;est débité pendant l&apos;essai ; la première échéance (mois, trimestre ou année, selon le rythme choisi) est prélevée à son terme, sauf résiliation avant cette date depuis la page Abonnement. Un seul essai par entreprise.</p>
      <h2>5. Prix et paiement</h2>
      <p>Les formules se paient par utilisateur, c&apos;est-à-dire par commercial suivi (salarié, freelance ou agence), sans limite de nombre : {PLANS.starter.name} à {euros(PLANS.starter.price)} € HT (sans fonctions d&apos;intelligence artificielle), {PLANS.agency.name} à {euros(PLANS.agency.price)} € HT (avec la transcription, l&apos;analyse IA des appels et l&apos;assistant IA) et {PLANS.premium.name} à {euros(PLANS.premium.price)} € HT (avec en plus l&apos;écoute des enregistrements, les briefs et débriefs de rendez-vous, la transcription automatique et le connecteur Claude). Ces prix s&apos;entendent par utilisateur et par mois, pour un paiement mensuel. Chaque formule peut aussi être réglée au trimestre ({euros(PLAN_PRICES.starter.quarter)} €, {euros(PLAN_PRICES.agency.quarter)} € et {euros(PLAN_PRICES.premium.quarter)} € HT par utilisateur et par trimestre) ou à l&apos;année ({euros(PLAN_PRICES.starter.year)} €, {euros(PLAN_PRICES.agency.year)} € et {euros(PLAN_PRICES.premium.year)} € HT par utilisateur et par an), payable d&apos;avance pour la période. Le montant de chaque échéance est le prix de la formule multiplié par le nombre d&apos;utilisateurs de l&apos;abonnement ; l&apos;utilisateur ajoute ou retire des utilisateurs, ou change de formule, à tout moment depuis la page Abonnement, le montant étant ajusté au prorata. Les abonnements souscrits avant le 11 décembre 2026 conservent leurs conditions de prix. Les prix applicables sont ceux affichés au moment de la souscription. Le paiement se fait par carte, via Stripe, d&apos;avance pour chaque période (mois, trimestre ou année) ; l&apos;abonnement se renouvelle tacitement à chaque échéance, pour une période de même durée. En cas d&apos;échec de paiement, l&apos;accès est maintenu pendant les relances automatiques, puis suspendu si le paiement n&apos;aboutit pas. Toute modification de prix est annoncée au moins 30 jours à l&apos;avance et s&apos;applique au renouvellement suivant.</p>
      <h2>6. Résiliation</h2>
      <p>L&apos;utilisateur résilie à tout moment depuis la page Abonnement, qui ouvre l&apos;espace de gestion Stripe ; la résiliation est immédiate et prend effet à la fin de la période payée, sans remboursement de la période en cours. Les données de prospection sont supprimées 30 jours après la fin du contrat. L&apos;Éditeur peut suspendre ou résilier un compte en cas de manquement grave aux présentes conditions.</p>
      <h2>7. Outils connectés et données importées</h2>
      <p>L&apos;utilisateur connecte ses propres outils (Minari, lemlist, Skipcall, Aircall, Ringover, JustCall, Allo, Dialpad, Close, Salesloft, Apollo, Gong, Zapier, Make, n8n…) avec ses identifiants, qui sont chiffrés. Il garantit disposer des droits nécessaires sur ces outils et sur les données qu&apos;ils contiennent, et respecter leurs conditions d&apos;utilisation. L&apos;Éditeur n&apos;est pas responsable de l&apos;indisponibilité ou des changements de ces outils tiers.</p>
      <h2>8. Intelligence artificielle</h2>
      <p>Les résumés, objections, relances, briefs et réponses de l&apos;assistant sont produits automatiquement et peuvent contenir des erreurs. Ils constituent une aide à la décision et doivent être vérifiés par l&apos;utilisateur.</p>
      <h2>9. Disponibilité et responsabilité</h2>
      <p>L&apos;Éditeur met en œuvre les moyens raisonnables pour assurer la disponibilité et la sécurité du Service (obligation de moyens). Sa responsabilité est limitée aux dommages directs et plafonnée aux sommes payées par l&apos;utilisateur au cours des 12 derniers mois. Les pertes indirectes (chiffre d&apos;affaires, clientèle, données) sont exclues.</p>
      <h2>10. Données personnelles : sous-traitance (article 28 du RGPD)</h2>
      <p>Pour les données de prospection (prospects, appels, enregistrements, transcriptions) que l&apos;utilisateur fait traiter par le Service, l&apos;utilisateur est <b>responsable de traitement</b> et l&apos;Éditeur <b>sous-traitant</b>. À ce titre, l&apos;Éditeur :</p>
      <ul>
        <li>ne traite ces données que sur instruction de l&apos;utilisateur, pour fournir le Service ;</li>
        <li>veille à la confidentialité des personnes autorisées à y accéder ;</li>
        <li>met en œuvre des mesures de sécurité adaptées : chiffrement des identifiants des outils, cloisonnement des données par entreprise et par commercial, accès sécurisé, téléphone et email des prospects chiffrés ;</li>
        <li>recourt aux sous-traitants listés dans la <a href="/confidentialite">politique de confidentialité</a>, encadrés par des clauses contractuelles types pour les transferts hors UE, et informe l&apos;utilisateur de tout changement ;</li>
        <li>aide l&apos;utilisateur à répondre aux demandes d&apos;exercice de droits ;</li>
        <li>notifie à l&apos;utilisateur toute violation de données le concernant dans les meilleurs délais, et <b>au plus tard 48 heures</b> après en avoir eu connaissance, par email à l&apos;adresse du compte, avec les informations utiles (nature de l&apos;incident, données concernées, mesures prises) pour lui permettre de prévenir la CNIL sous 72 heures si nécessaire ;</li>
        <li>supprime les données à la fin du contrat, après un délai de 30 jours permettant l&apos;export, sauf obligation légale de conservation ;</li>
        <li>met à disposition les informations nécessaires pour démontrer le respect de ces obligations.</li>
      </ul>
      <p>L&apos;utilisateur reste responsable de la licéité de sa prospection (base légale, information des prospects, droit d&apos;opposition, règles de démarchage B2B). En particulier, il lui appartient :</p>
      <ul>
        <li><b>d&apos;informer les personnes appelées que l&apos;appel est enregistré</b>, avant ou au début de l&apos;appel, de leur indiquer pourquoi et de leur permettre de s&apos;y opposer. Sans cette information, l&apos;enregistrement et la transcription ne doivent pas être activés ;</li>
        <li><b>d&apos;informer ses commerciaux</b> (salariés, indépendants ou prestataires) que leurs appels, leurs résultats et leurs enregistrements sont suivis dans le Service, avant de les y ajouter, et de consulter le comité social et économique lorsqu&apos;il existe ;</li>
        <li>de ne pas utiliser le Service pour une écoute permanente ou cachée, ni pour d&apos;autres finalités que le suivi de l&apos;activité commerciale, la formation et l&apos;amélioration de la prospection.</li>
      </ul>
      <h2>11. Modification des conditions</h2>
      <p>Les conditions peuvent évoluer ; l&apos;utilisateur est informé au moins 30 jours avant l&apos;entrée en vigueur d&apos;une modification importante et peut résilier s&apos;il la refuse.</p>
      <h2>12. Droit applicable</h2>
      <p>Les présentes conditions sont soumises au droit français. À défaut d&apos;accord amiable, tout litige relève des tribunaux compétents du ressort du siège de l&apos;Éditeur.</p>
      <h2>Contact</h2>
      <p><V v={L.email} /></p>
    </LegalPage>
  );
}
