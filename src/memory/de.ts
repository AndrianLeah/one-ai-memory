/** The starter notes of a memory in German, with the words of src/layouts.ts. */

import type { Starter } from "../templates.ts";

export const de: Starter = {
  answerLanguage: "Deutsch",
  defaultRules: ["Antworte auf Deutsch. Warum: Es ist meine Arbeitssprache.", "Speichere keine sensiblen Daten im Gedächtnis.", "Lies die Regeln des Projekts, bevor du Code vorschlägst."],
  emptyRule: "- …  Wann: … Warum: …",
  context: `# Über mich

- Name: {name}
- Beruf: {work}
- Antwortsprache: {answerLanguage}

## Globale Regeln

Sie gelten für jeden Assistenten und jedes Gespräch. Eine Regel pro Zeile: was zu tun ist, wann sie gilt (wenn nicht überall), warum.

{rules}

## Aktive Projekte

- Noch keine. Jedes Projekt hat seine eigene Datei in \`projekte/\`.

## Gedächtniskarte

| Was | Wo |
|---|---|
| Wer ich bin, globale Regeln | \`context.md\` (nur ich bearbeite sie) |
| Ziel, Regeln, Entscheidungen, Stand und nächste Schritte eines Projekts | \`projekte/<name>.md\` (Vorlage: \`projekte/_vorlage.md\`) |
| Wiederverwendbare technische Erkenntnisse (Problem, Ursache, Lösung) | \`erkenntnisse.md\`, mit memory_append |
| Vorgeschlagene globale Regeln, die auf meine Freigabe warten | \`vorschläge.md\`, mit memory_append |
| Notizen zu den Sitzungen | \`tagebuch/JJJJ-MM.md\`, mit memory_append |
| Code-Regeln (Build, Tests, Konventionen) | \`AGENTS.md\` im Repository des Projekts, nicht hier |

Jede Information steht an genau einer Stelle: Ist sie schon da, aktualisiere sie, statt sie zu wiederholen.
`,
  proposals: `# Regelvorschläge

Assistenten können \`context.md\` nicht ändern: Soll eine Regel oder eine Zeile hinzugefügt, geändert oder entfernt werden, schlagen sie es hier mit memory_append vor, ein Vorschlag pro Änderung. Ich genehmige oder verwerfe sie auf der Seite „Vorschläge“ von One AI Memory.

Format jedes Vorschlags:

- Regel: der neue Text (zum Hinzufügen oder Ändern)
- Ersetzt: die aktuelle Zeile, genau kopiert (um sie zu ändern); oder Entfernen: die Zeile, die wegfallen soll
- Wo: \`context.md\` oder die Datei des Projekts
- Abschnitt: die Überschrift, unter der sie steht (zum Beispiel eine Gruppe der globalen Regeln)
- Wann: …
- Warum: …

Eine Regel ist eine Zeile: mit Wann und Warum höchstens 600 Zeichen. Teile eine längere in mehrere Vorschläge auf.
`,
  lessons: `# Erkenntnisse

Dinge, die man bei der Arbeit gelernt hat und die in anderen Projekten helfen können. Sie werden mit memory_append hinzugefügt; jede ist kurz.

Format jeder Erkenntnis:

- Problem: was passiert ist
- Umstände: Tool, Version, Bedingungen
- Lösung: was beim nächsten Mal zu tun ist
- Beleg: Link, Befehl mit seiner Ausgabe oder Commit (fehlt er, schreibe „noch zu prüfen“)
`,
  projectTemplate: `# Projektname

Eine Zeile: was es ist, für wen und wo es steht.

## Stand

Wo die Dinge stehen (am Ende jeder Sitzung aktualisiert).

## Nächste Schritte

- [ ] …

## Ziel

Was es leisten muss und für wen.

## Projektregeln

Sie gelten nur bei der Arbeit an diesem Projekt. Eine Regel pro Zeile: was zu tun ist, wann sie gilt, warum.

- …  Wann: … Warum: …

## Technologien

- …

## Entscheidungen

- JJJJ-MM-TT: was entschieden wurde und warum. Ersetzt eine Entscheidung eine frühere, schreib das dazu, statt die alte zu löschen.
`,
};
