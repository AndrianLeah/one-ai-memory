/** Notes: the index, one note, and what the owner changes in it. */

import { describeCommit } from "../commits.ts";
import { byteSize } from "../bytes.ts";
import { ConflictError, HttpError } from "../errors.ts";
import { assertSize } from "../guard.ts";
import { backlinksOf } from "../health.ts";
import { numberIn, text } from "../http.ts";
import { t } from "../i18n.ts";
import { CONTEXT_FILE } from "../layouts.ts";
import { formatRule, parseProposals } from "../proposals.ts";
import { isProtected } from "../protection.ts";
import { statusOf, titleOf } from "../search.ts";
import { insertLine, removeItem, replaceItem, sectionsOf, tickTask } from "../sections.ts";
import { oneLine } from "../text.ts";
import type { MemoryLayout } from "../vocabulary.ts";
import { commitId, type Handlers, noteAt, pathIn, ruleLine, type WebRequest } from "./request.ts";

/** What POST /api/line does to a note: its new content, and what the commit says. */
interface LineEdit {
  content: string;
  subject: string;
  trailer?: string | null;
}

/**
 * One line of a note, from the note's own page: a rule added to a group, changed or deleted from its
 * card, a next step ticked. The version checked before keeps the line numbers true.
 */
async function editLine(web: WebRequest, body: Record<string, unknown>, path: string, content: string, { lang }: MemoryLayout): Promise<LineEdit> {
  const at = Number(body.line);
  const itemThere = () => {
    const item = sectionsOf(content)
      .flatMap((section) => section.items)
      .find((candidate) => candidate.start === at);
    if (!item) throw new HttpError(409, "ruleGone");
    return item;
  };
  const written = async () => {
    const line = ruleLine(formatRule({ rule: text(body.rule), when: text(body.when) || null, why: text(body.why) || null }, lang));
    if (text(body.rule).trim().length < 3) throw new HttpError(400, "ruleEmpty");
    return { line, trailer: await web.sensitive([line], body.allowSensitive) };
  };
  switch (body.op) {
    case "tick": {
      const ticked = tickTask(content, at, body.done === true);
      if (!ticked) throw new HttpError(409, "ruleGone");
      return { content: ticked.content, subject: `${t(lang, body.done === true ? "taskDone" : "taskReopened")}: ${oneLine(ticked.task, 80)}` };
    }
    case "add": {
      const { line, trailer } = await written();
      return { content: insertLine(content, path, line, text(body.group) || null, lang), subject: `${t(lang, "newRule")}: ${oneLine(line, 80)}`, trailer };
    }
    case "change": {
      const { line, trailer } = await written();
      return { content: replaceItem(content, itemThere(), line), subject: `${t(lang, "ruleChanged")}: ${oneLine(line, 80)}`, trailer };
    }
    case "remove": {
      const item = itemThere();
      return { content: removeItem(content, item), subject: `${t(lang, "ruleRemoved")}: ${oneLine(item.text, 80)}` };
    }
    default:
      throw new HttpError(400, "badRequest");
  }
}

export const noteRoutes = {
  "GET /api/memory": async ({ memory }) => {
    const [store, layout, settings] = await Promise.all([memory.store(), memory.layout(), memory.settings()]);
    const { commit, files } = await store.snapshot();
    const changes = await store.lastChanges();
    const proposals = files[layout.proposals];
    return {
      commit,
      proposals: proposals ? (await parseProposals(proposals.content)).length : 0,
      proposalsFile: layout.proposals,
      files: Object.entries(files)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([path, { content }]) => ({
          path,
          title: titleOf(content) || null,
          status: statusOf(content),
          bytes: byteSize(content),
          entries: content.match(/^### /gm)?.length ?? 0,
          updated: changes[path]?.date ?? null,
          updatedBy: changes[path]?.author ?? null,
          protected: isProtected(path, settings.protectedPaths),
        })),
    };
  },

  "GET /api/file": async ({ memory, query }) => {
    const store = await memory.store();
    const path = await pathIn(store, query.get("path"));
    const file = await store.read(path);
    if (!file) throw new HttpError(404, "noteMissing");
    return { path, content: file.content, version: file.version, protected: isProtected(path, (await memory.settings()).protectedPaths) };
  },

  "PUT /api/file": async (web) => {
    const body = await web.body();
    const store = await web.memory.store();
    const path = await pathIn(store, body.path);
    const content = text(body.content);
    const version = text(body.version) || undefined;
    assertSize(content);
    const existing = await store.read(path);
    const reason = oneLine(text(body.reason), 100) || `${t((await web.memory.layout()).lang, version ? "update" : "create")} ${path}`;
    const trailer = await web.sensitive([content, reason], body.allowSensitive);
    if (existing && !version) throw new HttpError(409, "noteExists", { conflict: true });
    if (!existing && version) throw new HttpError(409, "noteGone", { conflict: true });
    if (existing && existing.version !== version) throw new ConflictError();
    if (existing?.content === content) return { path, version: existing.version, unchanged: true };
    const saved = await store.put(path, content, { version, ...web.commit(reason, trailer) });
    return { path, version: saved.version, commit: saved.commit };
  },

  "DELETE /api/file": async (web) => {
    const store = await web.memory.store();
    const path = await pathIn(store, web.query.get("path"));
    const { version } = await noteAt(store, path, web.query.get("version"));
    const { lang } = await web.memory.layout();
    const { commit } = await store.remove(path, { version, ...web.commit(`${t(lang, "delete")} ${path}`) });
    return { path, commit };
  },

  "POST /api/line": async (web) => {
    const body = await web.body();
    const store = await web.memory.store();
    const path = await pathIn(store, body.path);
    const { content, version } = await noteAt(store, path, body.version);
    const edit = await editLine(web, body, path, content, await web.memory.layout());
    if (edit.content === content) return { path, version, unchanged: true, content };
    const saved = await store.put(path, edit.content, { version, ...web.commit(edit.subject, edit.trailer) });
    return { path, version: saved.version, commit: saved.commit, content: edit.content };
  },

  /** Rename or move a note: one commit, so there are never two copies nor none. */
  "POST /api/move": async (web) => {
    const body = await web.body();
    const [store, layout] = await Promise.all([web.memory.store(), web.memory.layout()]);
    const from = await pathIn(store, body.from);
    const to = await pathIn(store, body.to);
    if (from === CONTEXT_FILE || from === layout.proposals) throw new HttpError(400, "cannotMove");
    const { content, version } = await noteAt(store, from, body.version);
    if (from === to) return { path: to, version, unchanged: true };
    if (await store.read(to)) throw new HttpError(409, "noteExists", { conflict: true });
    const moved = await store.commitFiles(
      [
        { path: to, content },
        { path: from, content: null, version },
      ],
      web.commit(`${t(layout.lang, "move")} ${from} → ${to}`),
    );
    return { path: to, version: moved.versions[to]!, commit: moved.commit };
  },

  /** Puts a note back as it was right after one of its changes. */
  "POST /api/restore": async (web) => {
    const body = await web.body();
    const store = await web.memory.store();
    const path = await pathIn(store, body.path);
    const sha = commitId(body.sha);
    const content = await store.readAt(path, sha);
    if (content === null) throw new HttpError(404, "noteMissing");
    const existing = await store.read(path);
    if (existing && existing.version !== text(body.version)) throw new ConflictError();
    if (existing?.content === content) return { path, version: existing.version, unchanged: true };
    const reason = `${t((await web.memory.layout()).lang, "restore")} ${path} (${sha.slice(0, 7)})`;
    const saved = await store.put(path, content, { version: existing?.version, ...web.commit(reason) });
    return { path, version: saved.version, commit: saved.commit };
  },

  "GET /api/links": async ({ memory, query }) => {
    const store = await memory.store();
    return { backlinks: backlinksOf(await pathIn(store, query.get("path")), (await store.snapshot()).files) };
  },

  "GET /api/history": async ({ memory, query }) => {
    const store = await memory.store();
    const path = query.get("path") ? await pathIn(store, query.get("path")) : undefined;
    return { commits: (await store.history(path, numberIn(query, "limit", { min: 1, max: 100, fallback: 20 }))).map(describeCommit) };
  },
} satisfies Partial<Handlers>;
