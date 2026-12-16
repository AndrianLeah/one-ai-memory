/**
 * The memory's own words in each language it can be written in: its folders and special
 * files, the section headings and proposal labels the server reads, and how a new memory's
 * repository is named. Pure data, shared with the web interface (web/src/pages/memory.tsx);
 * the starter notes written with these words are in src/memory/<code>.ts.
 */

export const MEMORY_LANGS = ["it", "en", "de", "es", "fr", "ja", "ko", "pt", "zh"] as const;
export type Lang = (typeof MEMORY_LANGS)[number];

/** A proposal's fields, as src/proposals.ts reads them. */
export type Field = "rule" | "target" | "when" | "why" | "replaces" | "remove" | "group";

export interface Layout {
  context: string;
  proposals: string;
  lessons: string;
  projects: string;
  journal: string;
  projectTemplate: string;
  /** Where finished notes go. */
  archive: string;
  /** A month's journal heading; {month} is the month and the year, as the language writes them. */
  journalHeading: string;
  /** Section headings the server reads, without the "## ". */
  headings: { globalRules: string; projectRules: string; status: string; nextSteps: string };
  /** The word a heading of rules starts or ends with ("Regole del progetto", "Project rules"). */
  rulesWord: string;
  /** A proposal's labels, as the starter proposals file shows them; "when" and "why" also end a rule line. */
  labels: Record<Field, string>;
  /** Other words an assistant may write for those labels, lower case. */
  aliases: Record<string, Field>;
  /** How the language ends a sentence, puts a label before its text, and separates sentences. */
  period: string;
  colon: string;
  space: string;
  /** A new memory's repository: its suggested name and description, and the GitHub App's description. */
  repo: { name: string; description: string; app: string };
}

export const LAYOUTS: Record<Lang, Layout> = {
  it: {
    context: "context.md",
    proposals: "proposte.md",
    lessons: "lezioni.md",
    projects: "progetti/",
    journal: "diario/",
    projectTemplate: "progetti/_modello.md",
    archive: "archivio/",
    journalHeading: "# Diario di {month}",
    headings: { globalRules: "Regole globali", projectRules: "Regole del progetto", status: "Stato", nextSteps: "Prossimi passi" },
    rulesWord: "Regole",
    labels: { rule: "Regola", replaces: "Sostituisce", remove: "Togli", target: "Dove", group: "Sezione", when: "Quando", why: "Perché" },
    aliases: {
      "nuova regola": "rule",
      "quando si applica": "when",
      perche: "why",
      "al posto di": "replaces",
      cambia: "replaces",
      rimuovi: "remove",
      elimina: "remove",
      file: "target",
      gruppo: "group",
    },
    period: ".",
    colon: ": ",
    space: " ",
    repo: {
      name: "memoria-ai",
      description: "Memoria condivisa dei miei assistenti AI",
      app: "One AI Memory: la memoria condivisa dei tuoi assistenti AI. Legge e scrive solo il repository della memoria.",
    },
  },
  en: {
    context: "context.md",
    proposals: "proposals.md",
    lessons: "lessons.md",
    projects: "projects/",
    journal: "journal/",
    projectTemplate: "projects/_template.md",
    archive: "archive/",
    journalHeading: "# Journal, {month}",
    headings: { globalRules: "Global rules", projectRules: "Project rules", status: "Status", nextSteps: "Next steps" },
    rulesWord: "Rules",
    labels: { rule: "Rule", replaces: "Replaces", remove: "Remove", target: "Where", group: "Section", when: "When", why: "Why" },
    aliases: {
      "new rule": "rule",
      target: "target",
      replace: "replaces",
      "instead of": "replaces",
      change: "replaces",
      delete: "remove",
      group: "group",
    },
    period: ".",
    colon: ": ",
    space: " ",
    repo: {
      name: "ai-memory",
      description: "Shared memory of my AI assistants",
      app: "One AI Memory: the shared memory of your AI assistants. It reads and writes only the memory repository.",
    },
  },
  de: {
    context: "context.md",
    proposals: "vorschläge.md",
    lessons: "erkenntnisse.md",
    projects: "projekte/",
    journal: "tagebuch/",
    projectTemplate: "projekte/_vorlage.md",
    archive: "archiv/",
    journalHeading: "# Tagebuch, {month}",
    headings: { globalRules: "Globale Regeln", projectRules: "Projektregeln", status: "Stand", nextSteps: "Nächste Schritte" },
    rulesWord: "Regeln",
    labels: { rule: "Regel", replaces: "Ersetzt", remove: "Entfernen", target: "Wo", group: "Abschnitt", when: "Wann", why: "Warum" },
    aliases: { "neue regel": "rule", ersetze: "replaces", "statt": "replaces", entferne: "remove", löschen: "remove", datei: "target", gruppe: "group" },
    period: ".",
    colon: ": ",
    space: " ",
    repo: {
      name: "ki-gedaechtnis",
      description: "Gemeinsames Gedächtnis meiner KI-Assistenten",
      app: "One AI Memory: das gemeinsame Gedächtnis deiner KI-Assistenten. Es liest und schreibt nur das Repository des Gedächtnisses.",
    },
  },
  es: {
    context: "context.md",
    proposals: "propuestas.md",
    lessons: "lecciones.md",
    projects: "proyectos/",
    journal: "diario/",
    projectTemplate: "proyectos/_plantilla.md",
    archive: "archivo/",
    journalHeading: "# Diario, {month}",
    headings: { globalRules: "Reglas globales", projectRules: "Reglas del proyecto", status: "Estado", nextSteps: "Próximos pasos" },
    rulesWord: "Reglas",
    labels: { rule: "Regla", replaces: "Sustituye", remove: "Quitar", target: "Dónde", group: "Sección", when: "Cuándo", why: "Por qué" },
    aliases: {
      "nueva regla": "rule",
      reemplaza: "replaces",
      "en lugar de": "replaces",
      eliminar: "remove",
      donde: "target",
      archivo: "target",
      seccion: "group",
      grupo: "group",
      cuando: "when",
      "por que": "why",
    },
    period: ".",
    colon: ": ",
    space: " ",
    repo: {
      name: "memoria-ia",
      description: "Memoria compartida de mis asistentes de IA",
      app: "One AI Memory: la memoria compartida de tus asistentes de IA. Solo lee y escribe el repositorio de la memoria.",
    },
  },
  fr: {
    context: "context.md",
    proposals: "propositions.md",
    lessons: "leçons.md",
    projects: "projets/",
    journal: "journal/",
    projectTemplate: "projets/_modèle.md",
    archive: "archives/",
    journalHeading: "# Journal, {month}",
    headings: { globalRules: "Règles globales", projectRules: "Règles du projet", status: "État", nextSteps: "Prochaines étapes" },
    rulesWord: "Règles",
    labels: { rule: "Règle", replaces: "Remplace", remove: "Retirer", target: "Où", group: "Section", when: "Quand", why: "Pourquoi" },
    aliases: {
      "nouvelle règle": "rule",
      regle: "rule",
      remplacer: "replaces",
      "au lieu de": "replaces",
      supprimer: "remove",
      ou: "target",
      fichier: "target",
      groupe: "group",
    },
    period: ".",
    colon: " : ",
    space: " ",
    repo: {
      name: "memoire-ia",
      description: "Mémoire partagée de mes assistants IA",
      app: "One AI Memory : la mémoire partagée de vos assistants IA. Elle lit et écrit uniquement le dépôt de la mémoire.",
    },
  },
  ja: {
    context: "context.md",
    proposals: "提案.md",
    lessons: "教訓.md",
    projects: "プロジェクト/",
    journal: "日誌/",
    projectTemplate: "プロジェクト/_テンプレート.md",
    archive: "アーカイブ/",
    journalHeading: "# {month}の日誌",
    headings: { globalRules: "グローバルルール", projectRules: "プロジェクトのルール", status: "現状", nextSteps: "次のステップ" },
    rulesWord: "ルール",
    labels: { rule: "ルール", replaces: "置き換え", remove: "削除", target: "場所", group: "セクション", when: "適用条件", why: "理由" },
    aliases: { 新しいルール: "rule", 置換: "replaces", 変更: "replaces", ファイル: "target", グループ: "group", いつ: "when", 条件: "when" },
    period: "。",
    colon: "：",
    space: "",
    repo: {
      name: "ai-memory",
      description: "AI アシスタントの共有メモリ",
      app: "One AI Memory：AI アシスタントの共有メモリ。メモリのリポジトリだけを読み書きします。",
    },
  },
  ko: {
    context: "context.md",
    proposals: "제안.md",
    lessons: "교훈.md",
    projects: "프로젝트/",
    journal: "일지/",
    projectTemplate: "프로젝트/_템플릿.md",
    archive: "보관함/",
    journalHeading: "# {month} 일지",
    headings: { globalRules: "전역 규칙", projectRules: "프로젝트 규칙", status: "현재 상태", nextSteps: "다음 단계" },
    rulesWord: "규칙",
    labels: { rule: "규칙", replaces: "대체", remove: "삭제", target: "위치", group: "섹션", when: "적용 조건", why: "이유" },
    aliases: { "새 규칙": "rule", 변경: "replaces", 파일: "target", 그룹: "group", 언제: "when", 조건: "when" },
    period: ".",
    colon: ": ",
    space: " ",
    repo: {
      name: "ai-memory",
      description: "AI 어시스턴트의 공유 메모리",
      app: "One AI Memory: AI 어시스턴트의 공유 메모리. 메모리 저장소만 읽고 씁니다.",
    },
  },
  pt: {
    context: "context.md",
    proposals: "propostas.md",
    lessons: "lições.md",
    projects: "projetos/",
    journal: "diário/",
    projectTemplate: "projetos/_modelo.md",
    archive: "arquivo/",
    journalHeading: "# Diário, {month}",
    headings: { globalRules: "Regras globais", projectRules: "Regras do projeto", status: "Situação", nextSteps: "Próximos passos" },
    rulesWord: "Regras",
    labels: { rule: "Regra", replaces: "Substitui", remove: "Remover", target: "Onde", group: "Seção", when: "Quando", why: "Por quê" },
    aliases: { "nova regra": "rule", substituir: "replaces", "em vez de": "replaces", excluir: "remove", arquivo: "target", secao: "group", grupo: "group", "por que": "why" },
    period: ".",
    colon: ": ",
    space: " ",
    repo: {
      name: "memoria-ia",
      description: "Memória compartilhada dos meus assistentes de IA",
      app: "One AI Memory: a memória compartilhada dos seus assistentes de IA. Lê e escreve só o repositório da memória.",
    },
  },
  zh: {
    context: "context.md",
    proposals: "提议.md",
    lessons: "经验.md",
    projects: "项目/",
    journal: "日志/",
    projectTemplate: "项目/_模板.md",
    archive: "归档/",
    journalHeading: "# {month}日志",
    headings: { globalRules: "全局规则", projectRules: "项目规则", status: "现状", nextSteps: "下一步" },
    rulesWord: "规则",
    labels: { rule: "规则", replaces: "替换", remove: "删除", target: "位置", group: "章节", when: "适用场景", why: "原因" },
    aliases: { 新规则: "rule", 取代: "replaces", 修改: "replaces", 文件: "target", 分组: "group", 何时: "when", 理由: "why" },
    period: "。",
    colon: "：",
    space: "",
    repo: {
      name: "ai-memory",
      description: "我的 AI 助手的共享记忆",
      app: "One AI Memory：你的 AI 助手的共享记忆。只读写记忆所在的仓库。",
    },
  },
};

export const isLang = (code: unknown): code is Lang => typeof code === "string" && (MEMORY_LANGS as readonly string[]).includes(code);
