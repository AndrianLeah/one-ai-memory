/** Memory: the library on the left, a note or Today in the middle, what goes with it on the right. */

import { useEffect, useRef } from "react";
import type { MemoryIndex, Resource } from "../api/index.ts";
import { ErrorNote, Loading } from "../components/ui.tsx";
import { useT } from "../i18n/index.ts";
import { Library } from "./memory/library.tsx";
import { Note } from "./memory/note.tsx";
import { TodayView } from "./memory/today.tsx";

export function MemoryPage({ path, index }: { path: string | null; index: Resource<MemoryIndex> }) {
  /** The note just made from the library: it opens in the editor, once. */
  const made = useRef<string | null>(null);
  useEffect(() => {
    if (made.current === path) made.current = null;
  }, [path]);
  const { data } = index;

  return (
    <div className="memory-layout">
      <Library index={index} current={path} onMade={(note) => (made.current = note)} />
      {path ? (
        <Note key={path} path={path} index={data} edit={made.current === path} />
      ) : data?.files.length ? (
        <TodayView index={data} />
      ) : (
        <section className={`card note-card${data ? " empty-note" : ""}`}>{data ? <Empty /> : index.error ? <ErrorNote error={index.error} onRetry={index.reload} /> : <Loading />}</section>
      )}
    </div>
  );
}

function Empty() {
  const t = useT();
  return (
    <>
      <h1>{t("app.memory.empty.title")}</h1>
      <p>{t("app.memory.empty.text")}</p>
    </>
  );
}
