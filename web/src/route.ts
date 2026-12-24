/** The interface's addresses: which page one names, and the address of a page. */

export type Route =
  | { page: "memory"; path: string | null }
  | { page: "proposals" }
  | { page: "activity" }
  | { page: "connections" }
  /** One assistant of the Assistants page: its name, permissions and use. */
  | { page: "connection"; id: string }
  | { page: "connect" }
  | { page: "settings" };

/** An encoded text as it reads; one cut or typed wrong ("100%") stays as it is. */
export function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function parseRoute(pathname: string): Route {
  const address = decoded(pathname);
  if (address === "/proposals") return { page: "proposals" };
  if (address === "/activity") return { page: "activity" };
  if (address === "/connections" || address === "/connections/") return { page: "connections" };
  if (address === "/connections/new") return { page: "connect" };
  if (address.startsWith("/connections/") && address.length > "/connections/".length) return { page: "connection", id: address.slice("/connections/".length) };
  if (address === "/settings") return { page: "settings" };
  if (address.startsWith("/memory/")) return { page: "memory", path: address.slice("/memory/".length) || null };
  return { page: "memory", path: null };
}

export function hrefOf(route: Route): string {
  switch (route.page) {
    case "proposals":
      return "/proposals";
    case "activity":
      return "/activity";
    case "connections":
      return "/connections";
    case "connection":
      return `/connections/${encodeURIComponent(route.id)}`;
    case "connect":
      return "/connections/new";
    case "settings":
      return "/settings";
    case "memory":
      return route.path ? `/memory/${route.path.split("/").map(encodeURIComponent).join("/")}` : "/";
  }
}

export const noteHref = (path: string) => hrefOf({ page: "memory", path });
