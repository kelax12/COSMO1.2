// Article de blog, contenu partagé React + prerender. ESM pur.
//
// Deux dimensions, à ne jamais confondre :
//   - la colonne vertébrale (`slug`, dates, `related`) est COMMUNE à toutes
//     les langues : c'est une seule publication traduite, pas deux articles ;
//   - `locales` porte tout ce qui se traduit, `readingMinutes` compris (un
//     texte anglais n'a aucune raison de se lire dans le même temps que le
//     français).
//
// Une locale absente n'est jamais repliée en silence sur le français côté SEO :
// `articlesFor()` ne la publie pas, donc le prérendu ne peut pas produire une
// page anglaise au corps français. Voir src/content/blog/index.mjs.
export const article = {
  slug: "glossaire-productivite",
  datePublished: "2026-07-18",
  dateModified: "2026-07-18",
  // Suite de lecture : choisie par proximité de sujet, pas par date. Le tri
  // par récence envoyait les mêmes 3 liens depuis les 11 articles, ce qui
  // laissait 4 d'entre eux sans aucun lien entrant interne.
  related: ["methode-okr-exemples","time-blocking-guide","combien-de-temps-prendre-habitude"],
  locales: {
    fr: {
      title: "Glossaire de la productivité : 20 termes enfin définis clairement",
      metaTitle: "Glossaire productivité : OKR, time-blocking, deep work",
      description: "OKR, time-blocking, deep work, habit stacking, loi de Parkinson… 20 termes de la productivité définis en français, clairement, avec leur usage concret.",
      readingMinutes: 8,
      html: `
<p class="lead">Le monde de la productivité adore le jargon. Voici les 20 termes que vous croiserez partout, définis clairement et sans mystique, avec pour chacun ce qu'il faut vraiment en retenir.</p>

<h2 id="en-bref">Quels sont les termes de productivité à connaître ?</h2>
<p class="answer">Les plus utiles : OKR (un objectif qualitatif et deux à cinq résultats clés chiffrés), KPI (un indicateur suivi en continu), time-blocking (réserver des créneaux dans l'agenda pour ses tâches), matrice d'Eisenhower (trier selon l'urgence et l'importance), GTD (vider sa tête dans un système fiable) et habitude (un comportement devenu automatique).</p>
<figure><img src="/screenshots/dashboard.webp" srcset="/screenshots/dashboard-800.webp 800w, /screenshots/dashboard.webp 2560w" sizes="(max-width: 48rem) calc(100vw - 2rem), 45rem" width="1280" height="800" loading="lazy" decoding="async" alt="Le tableau de bord de Cosmo : tâches du jour, événements d'agenda, résultats clés et habitudes réunis sur un seul écran." /><figcaption>Le tableau de bord de Cosmo : tâches du jour, événements d'agenda, résultats clés et habitudes réunis sur un seul écran. Capture du mode démo, données fictives.</figcaption></figure>

<h2 id="objectifs">Objectifs &amp; mesure</h2>
<h3>OKR (Objectives &amp; Key Results)</h3>
<p>Système d'objectifs sur cycle court : une ambition qualitative prouvée par 2 à 5 résultats chiffrés. Popularisé par Intel puis Google. Cible saine : ~70 % de réussite. → <a href="/blog/methode-okr-exemples">Guide complet + 15 exemples</a>.</p>
<h3>Résultat clé (Key Result)</h3>
<p>La preuve chiffrée d'un objectif : valeur de départ, valeur cible, échéance. Mesure un résultat (« 5 entretiens décrochés »), pas une activité (« 50 candidatures envoyées »).</p>
<h3>Objectif SMART</h3>
<p>Grille de formulation : Spécifique, Mesurable, Atteignable, Réaliste, Temporellement défini. Utile pour rédiger ; insuffisant seul pour prioriser. → <a href="/blog/okr-vs-smart-vs-kpi">OKR vs SMART vs KPI</a>.</p>
<h3>KPI (Key Performance Indicator)</h3>
<p>Métrique surveillée en continu pour connaître la santé d'une activité. Un thermomètre, pas un plan d'action.</p>
<h3>North Star Metric</h3>
<p>LA métrique unique censée résumer la valeur délivrée par un produit (ex. : nuits réservées pour Airbnb). Concept utile, à condition de ne pas en changer tous les mois.</p>

<h2 id="temps">Gestion du temps</h2>
<h3>Time-blocking</h3>
<p>Réserver des créneaux d'agenda pour ses tâches au lieu de travailler « au fil de l'eau ». La tâche devient un rendez-vous. → <a href="/blog/time-blocking-guide">Guide complet</a>.</p>
<h3>Time-boxing</h3>
<p>Variante du time-blocking avec fin ferme : à la fin du créneau, on s'arrête, terminé ou pas. Idéal contre le perfectionnisme et les tâches sans fin naturelle.</p>
<h3>Task batching</h3>
<p>Regrouper les tâches de même nature (emails, factures, appels) dans un même bloc pour éliminer les changements de contexte.</p>
<h3>Deep work (travail profond)</h3>
<p>Terme de Cal Newport : travail en concentration totale sur une tâche cognitivement exigeante, sans interruption. La ressource la plus rare, et la plus productive, d'une journée de travail.</p>
<h3>Changement de contexte (context switching)</h3>
<p>Le coût cognitif de passer d'une tâche à une autre : une tâche interrompue puis reprise le même jour l'est en moyenne après 23 minutes (<a href="https://news.gallup.com/businessjournal/23146/too-many-interruptions-work.aspx">Gloria Mark, UC Irvine</a>).</p>
<h3>Méthode Pomodoro</h3>
<p>Travailler par intervalles de 25 minutes séparés de courtes pauses. Efficace pour démarrer quand la motivation manque ; moins adapté aux vraies sessions de deep work qu'il fragmente.</p>
<h3>Loi de Parkinson</h3>
<p>« Le travail s'étale de façon à occuper tout le temps disponible. » Corollaire pratique : donner moins de temps à une tâche la comprime. C'est le principe actif du time-boxing.</p>

<h2 id="priorisation">Priorisation</h2>
<h3>Matrice Eisenhower</h3>
<p>Classement des tâches selon deux axes (urgent, important) en 4 quadrants : faire, planifier, déléguer, supprimer. → <a href="/blog/matrice-eisenhower">Guide avec exemples</a>.</p>
<h3>MIT (Most Important Task)</h3>
<p>La (ou les 2-3) tâche(s) qui, si c'était la seule chose faite aujourd'hui, rendrait la journée réussie. Se choisit le matin, avant les emails.</p>
<h3>Eat the frog</h3>
<p>« Avalez le crapaud » : faire la tâche la plus pénible en premier, quand la volonté est au maximum. Attribué (approximativement) à Mark Twain, popularisé par Brian Tracy.</p>

<h2 id="habitudes">Habitudes</h2>
<h3>Streak (série)</h3>
<p>Nombre de jours consécutifs où une habitude a été tenue. Puissant moteur de motivation, à condition de savoir qu'un accroc isolé ne ruine rien. → <a href="/blog/combien-de-temps-prendre-habitude">Combien de temps pour prendre une habitude ?</a></p>
<h3>Habit stacking (empilement d'habitudes)</h3>
<p>Accrocher une nouvelle habitude à une routine existante : « après [habitude actuelle], je fais [nouvelle habitude] ». Le déclencheur contextuel bat l'heure abstraite.</p>
<h3>Heatmap d'habitudes</h3>
<p>Grille calendaire où chaque jour tenu colore une case (façon graphe de contributions GitHub). Rend la régularité, et les trous, visibles d'un coup d'œil.</p>
<h3>Règle des deux jours</h3>
<p>Ne jamais rater une habitude deux jours de suite. Fondée sur la recherche : l'accroc isolé n'a pas d'effet mesurable, c'est la répétition de l'accroc qui tue l'habitude.</p>
<h3>Loi des 21 jours (mythe)</h3>
<p>L'idée qu'une habitude se forme en 21 jours : un contresens sur une observation de Maxwell Maltz. La science (<a href="https://doi.org/10.1002/ejsp.674">Lally, 2009</a>) : 66 jours en médiane, de 18 à 254 selon les cas.</p>

<h2 id="pratique">Passer du glossaire à la pratique</h2>
<p>Tous ces concepts vivent au même endroit dans <a href="/">Cosmo</a> : les OKR avec progression automatique, le time-blocking par glisser-déposer, les priorités pour appliquer Eisenhower, et les habitudes avec heatmap et streaks. <a href="/signup">Gratuit</a>, démo instantanée sans inscription.</p>
`,
    },
  },
};
