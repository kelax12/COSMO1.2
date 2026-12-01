// Article de blog, contenu partagé React + prerender. ESM pur.
// Méthode GTD (Objectif 2K, branche SEO, mot clé « gtd »).
export const article = {
  slug: "methode-gtd",
  datePublished: "2026-12-01",
  dateModified: "2026-12-01",
  related: ["revue-hebdomadaire","matrice-eisenhower","gestion-du-temps-efficace"],
  locales: {
    fr: {
      title: "Méthode GTD : le guide simple de Getting Things Done en 5 étapes",
      metaTitle: "Méthode GTD : Getting Things Done expliqué en 5 étapes",
      description: "La méthode GTD (Getting Things Done) de David Allen en 5 étapes : capturer, clarifier, organiser, réfléchir, agir. Les listes à tenir, la règle des 2 minutes, un exemple.",
      readingMinutes: 8,
      faq: [
        ["Que veut dire GTD ?", "GTD signifie Getting Things Done, littéralement « faire avancer les choses ». C'est la méthode d'organisation publiée par David Allen en 2001."],
        ["Quelle est la règle des 2 minutes ?", "Si une action prend moins de deux minutes, faites-la tout de suite au moment où vous clarifiez votre boîte de réception : la noter et la ranger prendrait plus de temps que la faire."],
        ["GTD et OKR sont-ils compatibles ?", "Oui. GTD organise ce qui arrive au quotidien ; les OKR fixent la direction du trimestre. Les projets GTD les plus importants sont souvent ceux qui font avancer un résultat clé."],
      ],
      html: `
<p class="lead">La méthode GTD, pour <em>Getting Things Done</em>, a été décrite par David Allen en 2001. Son idée centrale tient en une phrase : votre tête sert à avoir des idées, pas à les stocker. Tant qu'une tâche n'est notée que dans votre mémoire, elle occupe de l'attention. GTD propose un système en cinq étapes pour tout sortir de sa tête et savoir, à chaque instant, quoi faire ensuite.</p>

<h2 id="en-bref">Qu'est-ce que la méthode GTD ?</h2>
<p class="answer">GTD est une méthode d'organisation en cinq étapes : capturer tout ce qui vous occupe l'esprit, clarifier ce que chaque élément demande, l'organiser dans la bonne liste, relire le système chaque semaine, puis agir en choisissant la prochaine action selon le contexte, le temps et l'énergie disponibles.</p>

<h2 id="etapes">Les 5 étapes de GTD</h2>

<h3 id="capturer">1. Capturer</h3>
<p>Tout ce qui vous passe par la tête et demande quelque chose (une idée, un rendez-vous à prendre, un mail à faire) va dans une boîte de réception unique : un carnet, une note, une liste dans votre application. Le but n'est pas de trier, seulement de ne rien perdre.</p>

<h3 id="clarifier">2. Clarifier</h3>
<p>Une fois par jour, videz la boîte de réception en posant deux questions à chaque élément :</p>
<ul>
<li><strong>Est-ce que ça demande une action ?</strong> Si non : à la poubelle, en référence, ou dans une liste « un jour peut-être ».</li>
<li><strong>Quelle est la prochaine action concrète ?</strong> Pas « préparer la réunion », mais « envoyer l'ordre du jour à l'équipe ».</li>
</ul>
<p>C'est ici que s'applique la <strong>règle des 2 minutes</strong> : si l'action prend moins de deux minutes, faites-la tout de suite.</p>

<h3 id="organiser">3. Organiser</h3>
<p>Chaque action trouve sa place dans une des listes de GTD :</p>
<div class="table-wrap"><table>
<thead><tr><th>Liste</th><th>Ce qu'on y met</th></tr></thead>
<tbody>
<tr><td>Prochaines actions</td><td>Les actions à faire dès que possible, souvent classées par contexte (ordinateur, téléphone, dehors)</td></tr>
<tr><td>Projets</td><td>Tout résultat qui demande plus d'une action</td></tr>
<tr><td>En attente</td><td>Ce que vous avez délégué ou attendez de quelqu'un</td></tr>
<tr><td>Agenda</td><td>Seulement ce qui a une date ou une heure fixe</td></tr>
<tr><td>Un jour peut-être</td><td>Les idées que vous ne voulez pas perdre, sans engagement</td></tr>
<tr><td>Référence</td><td>Les informations utiles qui ne demandent aucune action</td></tr>
</tbody>
</table></div>

<h3 id="reflechir">4. Réfléchir (la revue hebdomadaire)</h3>
<p>Le système ne tient que si vous le relisez. Chaque semaine, prenez trente minutes pour vider ce qui traîne, relire vos projets, vérifier que chacun a une prochaine action et décider des priorités. C'est l'étape que la plupart des gens abandonnent, et la raison pour laquelle leur système s'effondre. Le déroulé est détaillé dans notre <a href="/blog/revue-hebdomadaire">modèle de revue hebdomadaire</a>.</p>

<h3 id="agir">5. Agir</h3>
<p>Au moment de travailler, choisissez dans vos prochaines actions selon quatre critères, dans cet ordre : le contexte (où êtes-vous, avec quoi ?), le temps disponible, votre énergie, puis la priorité. Pour trancher la priorité, la <a href="/blog/matrice-eisenhower">matrice d'Eisenhower</a> complète bien GTD.</p>

<h2 id="exemple">Un exemple concret</h2>
<p>Vous notez dans la boîte de réception : « anniversaire de Léa samedi ». À la clarification, ce n'est pas une action mais un projet : il faut plusieurs étapes. Vous créez le projet « Anniversaire de Léa » et sa prochaine action, « demander à Tom s'il participe au cadeau » (contexte : téléphone). La date du samedi va dans l'agenda. Quand Tom a répondu, la réponse en attente devient la prochaine action suivante : « commander le cadeau ».</p>

<h2 id="limites">Les limites de GTD</h2>
<ul>
<li><strong>Il ne dit pas où aller.</strong> GTD organise très bien ce qui arrive, mais ne fixe pas d'objectifs. Sans direction, on peut traiter parfaitement des tâches qui ne comptent pas. C'est là que des <a href="/blog/methode-okr-exemples">OKR</a> trimestriels complètent la méthode.</li>
<li><strong>Il peut devenir lourd.</strong> Beaucoup de listes, beaucoup de contextes : commencez avec trois listes (boîte de réception, prochaines actions, agenda) et ajoutez le reste seulement si le besoin apparaît.</li>
<li><strong>Il ne réserve pas de temps.</strong> Une liste de prochaines actions ne garantit pas qu'on aura le temps de les faire. Le <a href="/blog/time-blocking-guide">time-blocking</a> place les actions importantes dans l'agenda.</li>
</ul>

<h2 id="outil">Appliquer GTD dans une application</h2>
<p>N'importe quelle liste de tâches peut porter GTD. Dans Cosmo, la liste de tâches sert de boîte de réception et de liste de prochaines actions, l'agenda reçoit ce qui a une date ou un créneau, et les objectifs donnent la direction qui manque à GTD : chaque projet important peut être relié à un résultat clé. <a href="/signup">Essayez Cosmo gratuitement</a> ou ouvrez la démo sans inscription.</p>

<h2 id="faq">Questions fréquentes</h2>
<h3>Que veut dire GTD ?</h3>
<p>GTD signifie Getting Things Done, littéralement « faire avancer les choses ». C'est la méthode d'organisation publiée par David Allen en 2001.</p>
<h3>Quelle est la règle des 2 minutes ?</h3>
<p>Si une action prend moins de deux minutes, faites-la tout de suite au moment où vous clarifiez votre boîte de réception : la noter et la ranger prendrait plus de temps que la faire.</p>
<h3>GTD et OKR sont-ils compatibles ?</h3>
<p>Oui. GTD organise ce qui arrive au quotidien ; les OKR fixent la direction du trimestre. Les projets GTD les plus importants sont souvent ceux qui font avancer un résultat clé.</p>
`,
    },
  },
};
