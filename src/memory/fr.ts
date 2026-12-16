/** The starter notes of a memory in French, with the words of src/layouts.ts. */

import type { Starter } from "../templates.ts";

export const fr: Starter = {
  answerLanguage: "français",
  defaultRules: [
    "Répondez en français. Pourquoi : c'est ma langue de travail.",
    "Ne stockez pas de données sensibles dans la mémoire.",
    "Avant de proposer du code, lisez les règles du projet.",
  ],
  emptyRule: "- …  Quand : … Pourquoi : …",
  context: `# À propos de moi

- Nom : {name}
- Métier : {work}
- Langue des réponses : {answerLanguage}

## Règles globales

Elles valent pour chaque assistant et chaque conversation. Une règle par ligne : ce qu'il faut faire, quand elle s'applique (si ce n'est pas partout), pourquoi.

{rules}

## Projets actifs

- Aucun pour l'instant. Chaque projet a son propre fichier dans \`projets/\`.

## Plan de la mémoire

| Quoi | Où |
|---|---|
| Qui je suis, règles globales | \`context.md\` (je suis le seul à le modifier) |
| Objectif, règles, décisions, état et prochaines étapes d'un projet | \`projets/<nom>.md\` (modèle : \`projets/_modèle.md\`) |
| Leçons techniques réutilisables (problème, cause, correctif) | \`leçons.md\`, avec memory_append |
| Règles globales proposées, en attente de mon accord | \`propositions.md\`, avec memory_append |
| Notes de session | \`journal/AAAA-MM.md\`, avec memory_append |
| Règles de code (build, tests, conventions) | \`AGENTS.md\` dans le dépôt du projet, pas ici |

Chaque information vit à un seul endroit : si elle est déjà là, mettez-la à jour au lieu de la répéter.
`,
  proposals: `# Propositions de règles

Les assistants ne peuvent pas modifier \`context.md\` : quand une règle ou une ligne doit être ajoutée, modifiée ou retirée, ils le proposent ici avec memory_append, une proposition par changement. Je les approuve ou les écarte depuis la page Propositions de One AI Memory.

Format de chaque proposition :

- Règle : le nouveau texte (à ajouter ou à modifier)
- Remplace : la ligne actuelle, copiée exactement (pour la modifier) ; ou Retirer : la ligne à enlever
- Où : \`context.md\` ou le fichier du projet
- Section : le titre sous lequel elle se place (par exemple un groupe des règles globales)
- Quand : …
- Pourquoi : …

Une règle tient sur une ligne : avec Quand et Pourquoi, 600 caractères au plus. Découpez une règle plus longue en plusieurs propositions.
`,
  lessons: `# Leçons

Ce qu'on apprend en travaillant et qui peut servir dans d'autres projets. Elles s'ajoutent avec memory_append ; chacune est courte.

Format de chaque leçon :

- Problème : ce qui s'est passé
- Contexte : outil, version, conditions
- Correctif : quoi faire la prochaine fois
- Preuve : lien, commande avec sa sortie ou commit (s'il manque, écrivez « à vérifier »)
`,
  projectTemplate: `# Nom du projet

Une ligne : ce que c'est, pour qui, et où on en est.

## État

Où en sont les choses (mis à jour à la fin de chaque session).

## Prochaines étapes

- [ ] …

## Objectif

Ce que le projet doit faire, et pour qui.

## Règles du projet

Elles ne valent que lorsqu'on travaille sur ce projet. Une règle par ligne : ce qu'il faut faire, quand elle s'applique, pourquoi.

- …  Quand : … Pourquoi : …

## Technologies

- …

## Décisions

- AAAA-MM-JJ : ce qui a été décidé et pourquoi. Quand une décision en remplace une autre, dites-le au lieu d'effacer l'ancienne.
`,
};
