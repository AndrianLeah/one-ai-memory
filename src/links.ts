/** Links between notes: where one leads, for the server's checks and for the page that opens it. Pure functions. */

/** A link's target as a memory path: from the memory's root (as the app opens them), else from the note's folder. */
export function resolveLink(from: string, raw: string, paths: ReadonlySet<string>): string {
  let target = raw;
  try {
    target = decodeURIComponent(raw);
  } catch {
    // keep it as written
  }
  const clean = (path: string) => {
    const out: string[] = [];
    for (const part of path.split("/")) {
      if (part === "..") out.pop();
      else if (part && part !== ".") out.push(part);
    }
    return out.join("/");
  };
  const fromRoot = clean(target);
  if (paths.has(fromRoot) || target.startsWith("/")) return fromRoot;
  const folder = from.includes("/") ? from.slice(0, from.lastIndexOf("/") + 1) : "";
  const relative = clean(folder + target);
  return paths.has(relative) ? relative : fromRoot;
}
