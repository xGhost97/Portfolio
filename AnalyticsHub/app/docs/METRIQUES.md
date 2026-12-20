# Définitions des métriques

Toutes les statistiques sont **calculées à partir des événements réellement reçus**. Rien n'est extrapolé, échantillonné ni simulé.

## Conventions générales

- **Période** : intervalle `[début, fin)`. « 7 / 30 / 90 derniers jours » = aujourd'hui + les 6 / 29 / 89 jours calendaires précédents (fuseau horaire de votre navigateur). « Dernière heure » et « 24 heures » sont glissantes.
- **Période précédente** : les mêmes jours décalés d'une période, sur la **même durée écoulée** (si aujourd'hui n'est commencé que depuis 10 h, le dernier jour de la période précédente est lui aussi limité à ses 10 premières heures). Les variations en % comparent ces deux intervalles.
- Variation affichée « nouveau » : la période précédente était à zéro (une hausse en % n'aurait pas de sens).
- **Rattachement des sessions** : une session appartient à la période qui contient son **début**.
- **Intervalles des graphiques** : 5 min (≤ 2 h), heure (≤ 3 jours), jour au-delà.

## Visiteurs et utilisateurs

| Métrique | Définition |
|---|---|
| Visiteur unique | `visitor_id` distinct ayant au moins une session dans la période. Identifiant aléatoire créé par le SDK et stocké sur l'appareil : un même humain sur deux navigateurs = 2 visiteurs ; stockage effacé / navigation privée = nouveau visiteur |
| Utilisateur actif | visiteur ayant eu au moins une **session engagée** dans la période |
| Nouveau visiteur | visiteur dont la **première visite** connue tombe dans la période |
| Visiteur récurrent | visiteur actif dans la période dont la première visite est antérieure |
| Utilisateur identifié | pseudonyme distinct transmis par `identify()` |
| Visiteurs actifs (temps réel) | visiteurs distincts ayant envoyé un événement horodaté dans les 5 dernières minutes. **Estimation basse** : un visiteur qui lit sans interagir peut ne rien envoyer |

### Totaux multi-projets

Le SDK génère des identifiants **différents pour chaque domaine** (aucun pistage entre sites). Le tableau de bord global affiche donc **« Visiteurs » = somme des visiteurs uniques de chaque projet** : une personne qui visite deux de vos sites compte deux fois. Cette limite est indiquée dans l'infobulle et dans les exports. Seuls les **utilisateurs identifiés** (même pseudonyme envoyé partout via `identify()`) sont dédupliqués entre projets.

## Sessions

| Métrique | Définition |
|---|---|
| Session | suite d'événements d'un visiteur sans interruption de plus de **30 minutes** (gérée par le SDK) |
| Durée de session | dernier événement − premier événement de la session (l'événement `engagement` envoyé à la sortie prolonge la mesure jusqu'au départ) ; 0 pour une session à un seul événement |
| Durée moyenne | somme des durées ÷ nombre de sessions |
| Vues par session | pages / écrans vus ÷ sessions |
| Session engagée | ≥ 2 pages ou écrans vus, **ou** ≥ 1 interaction (clic, lien, formulaire, téléchargement, événement personnalisé), **ou** durée ≥ 10 s |
| Taux de rebond | sessions **non** engagées ÷ sessions. Calculé uniquement pour les projets où il a un sens (sites et applications web par défaut, réglable par projet) ; « — » sinon |
| Page d'entrée / de sortie | première / dernière page vue (par horodatage) de la session, même si les événements sont arrivés dans le désordre |

## Pages, écrans et contenu

| Métrique | Définition |
|---|---|
| Pages vues | événements `pageview` + `screen_view` |
| Temps moyen sur une page | temps entre cette vue et la vue suivante de la même session, plafonné à 30 min ; la dernière vue d'une session n'est pas comptée (durée inconnue) |
| Taux de sortie | sessions terminées sur cette page ÷ sessions l'ayant vue |
| Navigation | paires (page → page suivante) dans une même session ; « (sortie) » si c'est la dernière |
| Parcours | 4 premières pages de chaque session |

## Interactions

Seuls les clics, liens, formulaires et événements **transmis** sont connus. Un bouton non capturé (SDK configuré avec `autoClicks: false`, élément non cliquable, code d'un jeu qui ne transmet rien) n'apparaît pas. « Clics enregistrés » = `click` + `link_click`.

Taux d'achèvement d'un formulaire = sessions ayant envoyé le formulaire ÷ sessions l'ayant commencé.

## Acquisition (canal de la session)

Déterminé à partir du **premier événement** de la session :
1. `utm_medium` ∈ {cpc, ppc, paid, display, cpm, banner…} → **Publicité payante** ; {email, newsletter} → **E-mail** ; {social…} → **Réseaux sociaux** ;
2. sinon présence de `utm_campaign` ou `utm_source` → **Campagnes** ;
3. sinon pas de référent → **Direct** (inclut les référents masqués par le navigateur ou le site d'origine) ;
4. sinon référent = moteur de recherche connu (Google, Bing, DuckDuckGo, Qwant, Ecosia, Yahoo, Brave…) → **Moteurs de recherche** ; réseau social connu → **Réseaux sociaux** ; autre domaine → **Sites référents**.

Un référent du même domaine que la page (navigation interne) est ignoré. Seul le **domaine** du référent est conservé.

## Rétention

- Cohorte : visiteurs dont la première visite tombe dans le même jour (ou la même semaine) calendaire.
- Retenu au jour/semaine N : au moins une session démarrée pendant le N-ième jour/semaine calendaire après celui de la première visite.
- Taux = retenus ÷ taille de la cohorte. Les cases dont le délai n'est pas encore écoulé sont vides (« · »), jamais à 0 %.
- Courbe : moyenne pondérée par la taille des cohortes mesurables.
- Granularité automatique : jour si la période ≤ 31 jours, semaine sinon.
- Fréquence : répartition du nombre de sessions par visiteur dans la période. Taux de visiteurs récurrents = part des visiteurs ayant ≥ 2 sessions dans la période.

## Conversions

- Objectif « événement » : atteint à chaque réception de l'événement choisi (type, nom, et éventuellement une propriété = valeur).
- Objectif « page vue » : vue d'un chemin exact ou d'un préfixe.
- **Conversions** = nombre d'événements correspondants ; **taux de conversion** = sessions ayant atteint l'objectif ÷ toutes les sessions de la période.
- **Entonnoir** : une session compte à l'étape N si elle a atteint les étapes 1 … N **dans cet ordre** (dans la même session, dans la période).
- Aucune conversion n'est supposée : un achat ou une inscription ne compte que si l'événement de **confirmation** est reçu.

## Erreurs et performances (métriques techniques)

Présentées à part des statistiques d'utilisation.
- Sessions avec erreur = sessions ayant transmis au moins un événement `error` ÷ sessions.
- Performance web : `page_load` (chargement complet), `lcp`, `cls` ; statistiques : moyenne, médiane, p75, p95, max.
- Jeu : `fps` (moyenne de chaque intervalle de 10 s), `frame_time_ms` (p95 de chaque intervalle), `ping_ms`, `latency_ms` (moyennes d'intervalle) ; p5 utile pour les FPS (« pires moments »).
- Déconnexions = erreurs de catégorie `network` + événements personnalisés `disconnect`.

## Optimisation des calculs

Les compteurs d'événements utilisent une table d'**agrégats horaires** mise à jour à l'ingestion ; seules les heures incomplètes en bord de période sont lues dans la table brute. Les sessions et visiteurs sont tenus à jour à l'ingestion. Les rapports sont mis en cache côté serveur et invalidés dès qu'un nouvel événement arrive pour le projet concerné.
