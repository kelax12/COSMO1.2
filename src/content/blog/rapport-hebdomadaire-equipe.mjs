// Article de blog, contenu partagé React + prerender. ESM pur.
// Rapport hebdomadaire d'équipe (Objectif 2K, branche SEO, mots clés
// « rapport hebdomadaire », « rapports hebdomadaires ») : cible entreprise.
// Distinct de revue-hebdomadaire (bilan personnel).
export const article = {
  slug: "rapport-hebdomadaire-equipe",
  datePublished: "2026-12-01",
  dateModified: "2026-12-01",
  related: ["reunion-hebdo-equipe","tableau-de-bord-productivite","modele-okr-startup"],
  locales: {
    fr: {
      title: "Rapport hebdomadaire d'équipe : modèle simple et exemple rempli",
      metaTitle: "Rapport hebdomadaire : modèle simple et exemple rempli",
      description: "Un modèle de rapport hebdomadaire d'équipe en 5 rubriques : objectifs, réalisations, écarts, blocages, priorités. Ce qu'il faut écrire, ce qu'il faut couper, et un exemple.",
      readingMinutes: 6,
      faq: [
        ["Que mettre dans un rapport hebdomadaire ?", "Cinq rubriques suffisent : l'état des objectifs, ce qui a été livré, les écarts et leur cause, les blocages, et les priorités de la semaine suivante."],
        ["Quelle longueur pour un rapport hebdomadaire ?", "Une page au maximum, idéalement une demi-page. Un rapport se lit en deux minutes ; au-delà, il n'est plus lu."],
        ["Qui doit écrire le rapport hebdomadaire ?", "Chaque membre met à jour son avancement ; le responsable de l'équipe en tire une synthèse pour la direction ou les autres équipes."],
      ],
      html: `
<p class="lead">Un rapport hebdomadaire sert à une chose : permettre à quelqu'un qui n'était pas là de comprendre, en deux minutes, où en est l'équipe et ce qu'elle attend de lui. La plupart des rapports échouent parce qu'ils racontent tout ce qui a été fait. Un bon rapport hebdomadaire dit ce qui a avancé, ce qui coince et ce qui vient. Voici un modèle en cinq rubriques.</p>

<h2 id="en-bref">Comment rédiger un rapport hebdomadaire ?</h2>
<p class="answer">Tenez-vous à une demi-page, en cinq rubriques : l'état des objectifs (chiffré), les réalisations de la semaine (trois au maximum), les écarts et leur cause, les blocages qui demandent une aide, et les trois priorités de la semaine suivante. Écrivez pour le lecteur pressé : la conclusion d'abord, les détails seulement s'ils changent une décision.</p>

<h2 id="modele">Le modèle en 5 rubriques</h2>
<div class="table-wrap"><table>
<thead><tr><th>Rubrique</th><th>Question à laquelle elle répond</th><th>Format</th></tr></thead>
<tbody>
<tr><td>1. Objectifs</td><td>Où en sommes-nous par rapport à ce qu'on vise ?</td><td>Un chiffre par résultat clé, avec la tendance</td></tr>
<tr><td>2. Réalisations</td><td>Qu'est-ce qui a été livré cette semaine ?</td><td>Trois lignes au maximum</td></tr>
<tr><td>3. Écarts</td><td>Qu'est-ce qui est en retard, et pourquoi ?</td><td>Une cause et une correction par écart</td></tr>
<tr><td>4. Blocages</td><td>De quoi avons-nous besoin, et de qui ?</td><td>Une demande précise, un nom</td></tr>
<tr><td>5. Priorités</td><td>Qu'allons-nous faire la semaine prochaine ?</td><td>Trois priorités, pas plus</td></tr>
</tbody>
</table></div>

<h2 id="exemple">Exemple de rapport hebdomadaire rempli</h2>
<p><strong>Équipe produit, semaine 48.</strong></p>
<ul>
<li><strong>Objectifs</strong> : activation à 41 % (cible 50 %, +3 points cette semaine) ; temps de chargement mobile à 2,9 s (cible 2,5 s, stable).</li>
<li><strong>Réalisations</strong> : nouvel écran d'accueil livré ; import CSV corrigé pour les fichiers de plus de 1 000 lignes.</li>
<li><strong>Écarts</strong> : le temps de chargement ne baisse pas. Cause : une image trop lourde sur la page d'accueil. Correction prévue jeudi.</li>
<li><strong>Blocages</strong> : besoin d'une validation juridique sur le nouveau texte d'inscription (demande à Claire).</li>
<li><strong>Priorités</strong> : alléger la page d'accueil ; tester le nouvel écran auprès de 5 utilisateurs ; préparer la revue trimestrielle.</li>
</ul>

<h2 id="couper">Ce qu'il faut couper</h2>
<ul>
<li><strong>La liste de toutes les tâches faites.</strong> Le lecteur veut le résultat, pas l'effort.</li>
<li><strong>Les réunions auxquelles on a participé.</strong> Elles ne sont pas un résultat.</li>
<li><strong>Le jargon interne.</strong> Si le rapport monte à la direction, chaque sigle doit pouvoir se comprendre seul.</li>
<li><strong>Les bonnes nouvelles noyées.</strong> Si un objectif est atteint, dites-le dans la première ligne.</li>
</ul>

<h2 id="automatiser">Gagner du temps : partir des données plutôt que d'une page blanche</h2>
<p>Le plus long dans un rapport hebdomadaire est de retrouver les chiffres. Si les objectifs et les tâches de l'équipe vivent déjà dans un outil, le rapport se résume à relire et à commenter. Dans le mode entreprise de Cosmo, les OKR de l'équipe, leur progression et les tâches terminées sont réunis dans un rapport : il ne reste qu'à écrire les écarts, les blocages et les priorités. Le rapport sert ensuite de support à la <a href="/blog/reunion-hebdo-equipe">réunion hebdo</a>. <a href="/entreprise-presentation">Découvrir Cosmo pour les équipes</a>.</p>
<p>Vous cherchez plutôt un bilan personnel de votre semaine ? Voir le <a href="/blog/revue-hebdomadaire">modèle de revue hebdomadaire</a>.</p>

<h2 id="faq">Questions fréquentes</h2>
<h3>Que mettre dans un rapport hebdomadaire ?</h3>
<p>Cinq rubriques suffisent : l'état des objectifs, ce qui a été livré, les écarts et leur cause, les blocages, et les priorités de la semaine suivante.</p>
<h3>Quelle longueur pour un rapport hebdomadaire ?</h3>
<p>Une page au maximum, idéalement une demi-page. Un rapport se lit en deux minutes ; au-delà, il n'est plus lu.</p>
<h3>Qui doit écrire le rapport hebdomadaire ?</h3>
<p>Chaque membre met à jour son avancement ; le responsable de l'équipe en tire une synthèse pour la direction ou les autres équipes.</p>
`,
    },
  },
};
