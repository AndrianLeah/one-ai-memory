/** The starter notes of a memory in Italian, with the words of src/layouts.ts. */

import type { Starter } from "../templates.ts";

export const it: Starter = {
  answerLanguage: "italiano",
  defaultRules: ["Rispondi in italiano. Perché: è la mia lingua di lavoro.", "Non salvare dati sensibili nella memoria.", "Prima di proporre codice, leggi le regole del progetto."],
  emptyRule: "- …  Quando: … Perché: …",
  context: `# Chi sono

- Nome: {name}
- Lavoro: {work}
- Lingua delle risposte: {answerLanguage}

## Regole globali

Valgono per ogni assistente e ogni conversazione. Una regola per riga: cosa fare, quando si applica (se non vale ovunque), perché.

{rules}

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
`,
  proposals: `# Proposte di regole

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
  lessons: `# Lezioni

Cose imparate lavorando che possono servire in altri progetti. Si aggiungono con memory_append; ognuna è breve.

Formato di ogni lezione:

- Problema: cosa è successo
- Quando si applica: strumento, versione, condizioni
- Soluzione: cosa fare la prossima volta
- Prova: link, comando con risultato o commit (se manca, scrivi «da verificare»)
`,
  projectTemplate: `# Nome progetto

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
};
