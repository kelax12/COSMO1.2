// Article de blog, contenu partagé React + prerender. ESM pur.
// Réunion hebdo d'équipe (Objectif 2K, branche SEO, mots clés « réunion hebdo »,
// « ordre du jour réunion ») : page d'entrée vers le mode entreprise.
export const article = {
  slug: "reunion-hebdo-equipe",
  datePublished: "2026-12-01",
  dateModified: "2026-12-01",
  related: ["rapport-hebdomadaire-equipe","modele-okr-equipe-marketing","revue-hebdomadaire"],
  locales: {
    fr: {
      title: "Réunion hebdo d'équipe : modèle d'ordre du jour en 30 minutes",
      metaTitle: "Réunion hebdo : modèle d'ordre du jour en 30 minutes",
      description: "Un modèle d'ordre du jour pour la réunion hebdo d'équipe : 30 minutes, 5 temps, des décisions plutôt qu'un tour de table. Les erreurs à éviter et un exemple rempli.",
      readingMinutes: 6,
      faq: [
        ["Combien de temps doit durer une réunion hebdo ?", "Trente minutes suffisent pour une équipe de cinq à huit personnes, à condition que l'avancement soit lu avant la réunion. Au-delà de quarante-cinq minutes, l'attention chute."],
        ["Quel jour faire la réunion d'équipe hebdomadaire ?", "Le lundi matin aligne la semaine qui commence ; le jeudi laisse le temps de corriger avant la fin de semaine. Le plus important est de garder le même créneau."],
        ["Faut-il un compte rendu ?", "Oui, mais court : les décisions prises, les actions avec un nom et une date. Trois lignes valent mieux qu'une page que personne ne relit."],
      ],
      html: `
<p class="lead">La réunion hebdo est le rendez-vous le plus courant d'une équipe, et souvent le plus décevant : un tour de table où chacun raconte sa semaine, sans décision à la fin. Une bonne réunion hebdomadaire dure trente minutes, se prépare en amont et sert à une seule chose : décider ce qui doit changer cette semaine. Voici un modèle d'ordre du jour prêt à copier.</p>

<h2 id="en-bref">Comment organiser une réunion hebdo efficace ?</h2>
<p class="answer">Fixez un créneau de trente minutes, toujours le même. Demandez à chacun de mettre à jour son avancement avant la réunion, pour ne pas le lire en séance. Suivez cinq temps : les chiffres de la semaine, les objectifs en retard, les blocages, les décisions, puis les actions avec un responsable et une date. Envoyez le compte rendu dans l'heure.</p>

<h2 id="ordre-du-jour">Le modèle d'ordre du jour</h2>
<div class="table-wrap"><table>
<thead><tr><th>Temps</th><th>Contenu</th><th>Durée</th></tr></thead>
<tbody>
<tr><td>1. Les chiffres</td><td>Où en sont les objectifs du trimestre ? Ce qui a bougé depuis la semaine dernière.</td><td>5 min</td></tr>
<tr><td>2. Les écarts</td><td>Les résultats clés en retard : pourquoi, et est-ce grave ?</td><td>8 min</td></tr>
<tr><td>3. Les blocages</td><td>Ce qui empêche quelqu'un d'avancer et demande l'aide de l'équipe.</td><td>7 min</td></tr>
<tr><td>4. Les décisions</td><td>Ce qu'on arrête, ce qu'on accélère, ce qu'on repousse.</td><td>5 min</td></tr>
<tr><td>5. Les actions</td><td>Qui fait quoi, pour quand. Relu à voix haute.</td><td>5 min</td></tr>
</tbody>
</table></div>
<p>Ce qui n'apparaît pas dans l'ordre du jour : le tour de table. Chacun lit l'avancement des autres avant la réunion. La séance ne sert qu'à ce qui demande d'être ensemble.</p>

<h2 id="preparer">Préparer la réunion en 10 minutes</h2>
<ol>
<li><strong>La veille</strong>, chaque membre met à jour ses tâches et ses résultats clés.</li>
<li><strong>Le responsable</strong> relit l'avancement et note les deux ou trois écarts qui méritent une discussion.</li>
<li><strong>L'ordre du jour</strong> part une heure avant, avec ces écarts nommés. Personne ne découvre un sujet en séance.</li>
</ol>

<h2 id="exemple">Exemple d'ordre du jour rempli</h2>
<p><strong>Équipe marketing, lundi 9 h 30, 30 minutes.</strong></p>
<ul>
<li><strong>Chiffres</strong> : 1 240 inscriptions sur 2 000 visées au trimestre (62 %, semaine 8 sur 13).</li>
<li><strong>Écarts</strong> : le résultat clé « 4 articles invités publiés » est à 1 sur 4. Cause : réponses des sites plus lentes que prévu.</li>
<li><strong>Blocages</strong> : Sarah attend les visuels pour la campagne de janvier.</li>
<li><strong>Décisions</strong> : relancer les sites deux fois au lieu d'une ; les visuels passent avant la refonte de la page tarifs.</li>
<li><strong>Actions</strong> : Marc relance les 6 sites (mercredi) ; Inès livre les visuels (jeudi).</li>
</ul>

<h2 id="erreurs">Les erreurs qui tuent la réunion hebdo</h2>
<ul>
<li><strong>Lire l'avancement en séance.</strong> C'est le tour de table qui fait durer la réunion une heure.</li>
<li><strong>Finir sans action nommée.</strong> Une décision sans responsable ni date n'est pas une décision.</li>
<li><strong>Parler de tout.</strong> Un sujet qui ne concerne que deux personnes se règle après, à deux.</li>
<li><strong>Changer de créneau chaque semaine.</strong> La régularité fait la moitié de l'efficacité.</li>
</ul>

<h2 id="cosmo">Préparer la réunion hebdo dans Cosmo</h2>
<p>Le mode entreprise de Cosmo réunit au même endroit ce dont la réunion a besoin : les OKR de l'équipe et leur progression, les tâches de chacun, et un rapport qui montre ce qui a avancé dans la semaine. L'avancement est lu avant la séance, et la réunion ne sert plus qu'à décider. Pour le document à envoyer ensuite, voir notre <a href="/blog/rapport-hebdomadaire-equipe">modèle de rapport hebdomadaire</a>. <a href="/entreprise-presentation">Découvrir Cosmo pour les équipes</a>.</p>

<h2 id="faq">Questions fréquentes</h2>
<h3>Combien de temps doit durer une réunion hebdo ?</h3>
<p>Trente minutes suffisent pour une équipe de cinq à huit personnes, à condition que l'avancement soit lu avant la réunion. Au-delà de quarante-cinq minutes, l'attention chute.</p>
<h3>Quel jour faire la réunion d'équipe hebdomadaire ?</h3>
<p>Le lundi matin aligne la semaine qui commence ; le jeudi laisse le temps de corriger avant la fin de semaine. Le plus important est de garder le même créneau.</p>
<h3>Faut-il un compte rendu ?</h3>
<p>Oui, mais court : les décisions prises, les actions avec un nom et une date. Trois lignes valent mieux qu'une page que personne ne relit.</p>
`,
    },
  },
};
