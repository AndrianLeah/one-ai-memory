/**
 * The starter notes the wizard writes into an empty memory, in Italian or
 * English, and the names of the files the server treats specially.
 */

import type { Lang } from "./config.ts";

export interface Layout {
  context: string;
  proposals: string;
  lessons: string;
  projects: string;
  journal: string;
  projectTemplate: string;
}

export const LAYOUTS: Record<Lang, Layout> = {
  it: {
    context: "context.md",
    proposals: "proposte.md",
    lessons: "lezioni.md",
    projects: "progetti/",
    journal: "diario/",
    projectTemplate: "progetti/_modello.md",
  },
  en: {
    context: "context.md",
    proposals: "proposals.md",
    lessons: "lessons.md",
    projects: "projects/",
    journal: "journal/",
    projectTemplate: "projects/_template.md",
  },
};

/** The language an existing memory is written in, from its file names; null when they don't tell. */
export function memoryLangOf(paths: Iterable<string>): Lang | null {
  const list = [...paths];
  const uses = (layout: Layout) =>
    list.some((p) => p === layout.proposals || p === layout.lessons || p.startsWith(layout.projects) || p.startsWith(layout.journal));
  const it = uses(LAYOUTS.it);
  const en = uses(LAYOUTS.en);
  return it && !en ? "it" : en && !it ? "en" : null;
}

/** The memory's folders and special files: from its files when they tell, else from the language. */
export function layoutOf(paths: Iterable<string>, lang: Lang): Layout {
  return LAYOUTS[memoryLangOf(paths) ?? lang];
}

/** The proposals file actually used: the one present in the memory, else the language's. */
export function proposalsFileOf(paths: Iterable<string>, lang: Lang): string {
  const all = new Set(paths);
  if (all.has(LAYOUTS[lang].proposals)) return LAYOUTS[lang].proposals;
  for (const layout of Object.values(LAYOUTS)) if (all.has(layout.proposals)) return layout.proposals;
  return LAYOUTS[lang].proposals;
}

export interface Profile {
  name?: string;
  work?: string;
  answerLanguage?: string;
  rules?: string[];
}

const DEFAULT_RULES: Record<Lang, string[]> = {
  it: ["Rispondi in italiano. Perché: è la mia lingua di lavoro.", "Non salvare dati sensibili nella memoria.", "Prima di proporre codice, leggi le regole del progetto."],
  en: ["Answer in English. Why: it is my working language.", "Do not store sensitive data in the memory.", "Before proposing code, read the project's rules."],
};

export function defaultRules(lang: Lang): string[] {
  return [...DEFAULT_RULES[lang]];
}

const clean = (text: string | undefined, max: number) =>
  (text ?? "").replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function buildContext(lang: Lang, profile: Profile = {}): string {
  const rules = (profile.rules ?? DEFAULT_RULES[lang]).map((r) => clean(r, 300)).filter(Boolean).slice(0, 30);
  const ruleLines = rules.length ? rules.map((r) => `- ${r}`).join("\n") : lang === "it" ? "- …  Quando: … Perché: …" : "- …  When: … Why: …";
  if (lang === "en") {
    return `# About me

- Name: ${clean(profile.name, 80) || "…"}
- Work: ${clean(profile.work, 160) || "…"}
- Answer language: ${clean(profile.answerLanguage, 40) || "English"}

## Global rules

They apply to every assistant and every conversation. One rule per line: what to do, when it applies (if not everywhere), why.

${ruleLines}

## Active projects

- None yet. Each project has its own file in \`projects/\`.

## Memory map

| What | Where |
|---|---|
| Who I am, global rules | \`context.md\` (only I edit it) |
| A project's goal, rules, decisions, status and next steps | \`projects/<name>.md\` (template: \`projects/_template.md\`) |
| Reusable technical lessons (problem, cause, fix) | \`lessons.md\`, with memory_append |
| Proposed global rules, waiting for my approval | \`proposals.md\`, with memory_append |
| Session notes | \`journal/YYYY-MM.md\`, with memory_append |
| Code rules (build, tests, conventions) | \`AGENTS.md\` in the project's repository, not here |

Each piece of information lives in one place: if it is already there, update it instead of repeating it.
`;
  }
  return `# Chi sono

- Nome: ${clean(profile.name, 80) || "…"}
- Lavoro: ${clean(profile.work, 160) || "…"}
- Lingua delle risposte: ${clean(profile.answerLanguage, 40) || "italiano"}

## Regole globali

Valgono per ogni assistente e ogni conversazione. Una regola per riga: cosa fare, quando si applica (se non vale ovunque), perché.

${ruleLines}

## Progetti attivi

- Nessuno per ora. Ogni progetto ha il suo file in \`progetti/\`.

## Mappa della memoria

| Cosa | Dove |
|---|---|
| Chi sono, regole globali | \`context.md\` (lo modifico solo io) |
| Obiettivo, regole, decisioni, stato e prossimi passi di un progetto | \`progetti/<nome>.md\` (modello: \`progetti/_modello.md\`) |
| Lezioni tecniche riusabili tra progetti (errore, causa, soluzione) | \`lezioni.md\`, con memory_append |
| Proposte di nuove regole globali, da approvare | \`proposte.md\`, con memory_append |
| Note di sessione | \`diario/AAAA-MM.md\`, con memory_append |
| Regole del codice (build, test, convenzioni) | \`AGENTS.md\` nel repository del progetto, non qui |

Ogni informazione va in un solo posto: se c'è già, aggiornala invece di ripeterla.
`;
}

const PROPOSALS: Record<Lang, string> = {
  it: `# Proposte di regole

Gli assistenti non possono modificare \`context.md\`: quando una regola o una riga andrebbe aggiunta, cambiata o tolta, la propongono qui con memory_append, una proposta per modifica. Le approvo o le scarto dalla pagina Proposte di One AI Memory.

Formato di ogni proposta:

- Regola: il testo nuovo (per aggiungere o cambiare)
- Sostituisce: la riga attuale, copiata tale e quale (per cambiarla); oppure Togli: la riga da togliere
- Dove: \`context.md\` oppure il file di progetto
- Sezione: il titolo sotto cui va (per esempio un gruppo delle regole globali)
- Quando si applica: …
- Perché: …

Una regola è una riga sola: con Quando e Perché, al massimo 600 caratteri. Una più lunga si divide in più proposte.
`,
  en: `# Rule proposals

Assistants cannot change \`context.md\`: when a rule or a line should be added, changed or removed, they propose it here with memory_append, one proposal per change. I approve or discard them from the Proposals page of One AI Memory.

Format of each proposal:

- Rule: the new text (to add or change)
- Replaces: the current line, copied exactly (to change it); or Remove: the line to take away
- Where: \`context.md\` or the project's file
- Section: the heading it goes under (for example a group of the global rules)
- When: …
- Why: …

A rule is one line: with When and Why, at most 600 characters. Split a longer one into several proposals.
`,
};

const LESSONS: Record<Lang, string> = {
  it: `# Lezioni

Cose imparate lavorando che possono servire in altri progetti. Si aggiungono con memory_append; ognuna è breve.

Formato di ogni lezione:

- Problema: cosa è successo
- Quando si applica: strumento, versione, condizioni
- Soluzione: cosa fare la prossima volta
- Prova: link, comando con risultato o commit (se manca, scrivi «da verificare»)
`,
  en: `# Lessons

Things learned while working that can help in other projects. They are added with memory_append; each one is short.

Format of each lesson:

- Problem: what happened
- When: tool, version, conditions
- Fix: what to do next time
- Proof: link, command with its output, or commit (if missing, write "to be checked")
`,
};

/**
 * What a session needs to resume comes first (models read the start of a long note best):
 * a one-line summary, which memory_context's index shows, then the status and next steps.
 */
const PROJECT_TEMPLATE: Record<Lang, string> = {
  it: `# Nome progetto

Una riga: cos'è, per chi, e a che punto è.

## Stato

Dove siamo arrivati (aggiornato a fine sessione).

## Prossimi passi

- [ ] …

## Obiettivo

Cosa deve fare e per chi.

## Regole del progetto

Valgono solo lavorando a questo progetto. Una regola per riga: cosa fare, quando si applica, perché.

- …  Quando: … Perché: …

## Tecnologie

- …

## Decisioni

- AAAA-MM-GG: cosa si è deciso e perché. Se una decisione ne sostituisce una precedente, scrivilo invece di cancellare quella vecchia.
`,
  en: `# Project name

One line: what it is, for whom, and where it stands.

## Status

Where things stand (updated at the end of each session).

## Next steps

- [ ] …

## Goal

What it must do, and for whom.

## Project rules

They apply only when working on this project. One rule per line: what to do, when it applies, why.

- …  When: … Why: …

## Technologies

- …

## Decisions

- YYYY-MM-DD: what was decided and why. When a decision replaces an earlier one, say so instead of deleting the old one.
`,
};

/** Every starter file, path → content. */
export function starterFiles(lang: Lang, profile: Profile = {}): Record<string, string> {
  const layout = LAYOUTS[lang];
  return {
    [layout.context]: buildContext(lang, profile),
    [layout.proposals]: PROPOSALS[lang],
    [layout.lessons]: LESSONS[lang],
    [layout.projectTemplate]: PROJECT_TEMPLATE[lang],
  };
}
