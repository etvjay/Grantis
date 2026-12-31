import {
  createElement,
  useCallback,
  useEffect,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
} from "react";

export type AppRoute =
  | { kind: "home" }
  | { kind: "docs"; slug: string }
  | { kind: "checkout"; handle: string }
  | { kind: "receipt-lookup" }
  | { kind: "receipt"; orderId: string }
  | { kind: "connect"; returnTo: string | null }
  | { kind: "app-resolve" }
  | { kind: "app-tickets" }
  | { kind: "app-studio"; section?: "queue" | "ticket" | "registry" | "settings" }
  | { kind: "not-found"; path: string };

const HANDLE_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const LAST_WORKSPACE_KEY = "grantis_last_workspace";
let internalNavCount = 0;

export function isSafeReturnTo(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/app")) return null;
  if (raw.startsWith("//")) return null;
  return raw;
}

export function getLastWorkspace(): "/app/tickets" | "/app/studio" {
  try {
    const val = window.localStorage.getItem(LAST_WORKSPACE_KEY);
    return val === "/app/studio" ? "/app/studio" : "/app/tickets";
  } catch {
    return "/app/tickets";
  }
}

export function setLastWorkspace(path: "/app/tickets" | "/app/studio") {
  try {
    window.localStorage.setItem(LAST_WORKSPACE_KEY, path);
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export function normalizeLegacyPath(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean.startsWith("/pay/")) {
    const h = clean.slice("/pay/".length).replace(/^@/, "").toLowerCase();
    return HANDLE_RE.test(h) ? `/@${h}` : null;
  }
  if (clean.startsWith("/ticket/")) {
    const id = clean.slice("/ticket/".length);
    return id ? `/r/${id}` : "/r";
  }
  if (clean === "/app/connect") {
    return "/connect";
  }
  return null;
}

function resolveCanonicalLocation(pathname: string, search: string) {
  const legacy = normalizeLegacyPath(pathname);
  const candidate = legacy ?? pathname;
  const clean = candidate.replace(/\/+$/, "") || "/";
  if (clean === "/app") {
    const target = getLastWorkspace();
    return { pathname: target, search, changed: true };
  }
  return { pathname: candidate, search, changed: legacy !== null };
}

export function parseRoute(pathname: string, search: string): AppRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(search);

  if (clean === "/") return { kind: "home" };
  if (clean === "/contracts") return { kind: "docs", slug: "contracts" };
  if (clean === "/proofs") return { kind: "docs", slug: "proofs" };
  if (clean === "/docs") return { kind: "docs", slug: "overview" };
  if (clean.startsWith("/docs/")) {
    const slug = decodeURIComponent(clean.slice("/docs/".length)).replace(/\/+$/, "");
    return { kind: "docs", slug: slug || "overview" };
  }
  if (clean === "/r") return { kind: "receipt-lookup" };
  if (clean.startsWith("/r/")) {
    const orderId = decodeURIComponent(clean.slice("/r/".length));
    return orderId ? { kind: "receipt", orderId } : { kind: "receipt-lookup" };
  }
  if (clean === "/connect") {
    return { kind: "connect", returnTo: isSafeReturnTo(params.get("returnTo")) };
  }
  if (clean === "/app") return { kind: "app-resolve" };
  if (clean === "/app/tickets") return { kind: "app-tickets" };
  if (clean === "/app/studio") return { kind: "app-studio", section: "queue" };
  if (clean === "/app/studio/ticket") return { kind: "app-studio", section: "ticket" };
  if (clean === "/app/studio/registry") return { kind: "app-studio", section: "registry" };
  if (clean === "/app/studio/settings") return { kind: "app-studio", section: "settings" };

  // Whole-segment handle match (never partial /@:handle).
  if (clean.startsWith("/@") && !clean.slice(2).includes("/")) {
    const handle = clean.slice(2).toLowerCase();
    if (HANDLE_RE.test(handle)) {
      return { kind: "checkout", handle };
    }
  }

  return { kind: "not-found", path: clean };
}

export function navigateTo(to: string, replace = false) {
  if (to === window.location.pathname + window.location.search + window.location.hash) {
    return;
  }
  if (replace) {
    window.history.replaceState({}, "", to);
  } else {
    internalNavCount += 1;
    window.history.pushState({}, "", to);
  }
  window.dispatchEvent(new PopStateEvent("popstate"));
  // A link to a section scrolls there itself.
  if (!to.includes("#")) window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
}

export function goBack(fallback = "/") {
  if (internalNavCount > 0 && window.history.length > 1) {
    internalNavCount = Math.max(0, internalNavCount - 1);
    window.history.back();
    return;
  }
  navigateTo(fallback);
}

export interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  to: string;
  replace?: boolean;
  onNavigate?: (to: string, replace?: boolean) => void;
}

export function Link({ to, replace, onNavigate, onClick, target, ...rest }: LinkProps) {
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      target === "_blank" ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }
    e.preventDefault();
    if (onNavigate) {
      onNavigate(to, replace);
    } else {
      navigateTo(to, replace);
    }
  }

  return createElement("a", { href: to, target, onClick: handleClick, ...rest });
}

export function useAppRoute() {
  const [loc, setLoc] = useState(() => {
    const resolved = resolveCanonicalLocation(window.location.pathname, window.location.search);
    if (resolved.changed) {
      window.history.replaceState({}, "", resolved.pathname + resolved.search);
    }
    return { pathname: resolved.pathname, search: resolved.search };
  });

  useEffect(() => {
    const onPop = () => {
      const resolved = resolveCanonicalLocation(window.location.pathname, window.location.search);
      if (resolved.changed) {
        window.history.replaceState({}, "", resolved.pathname + resolved.search);
      }
      setLoc({
        pathname: resolved.pathname,
        search: resolved.search,
      });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const route = parseRoute(loc.pathname, loc.search);

  useEffect(() => {
    if (route.kind === "app-tickets") {
      setLastWorkspace("/app/tickets");
    } else if (route.kind === "app-studio") {
      setLastWorkspace("/app/studio");
    }
  }, [route.kind]);

  const navigate = useCallback((to: string, replace = false) => {
    navigateTo(to, replace);
  }, []);

  return { route, navigate, pathname: loc.pathname };
}
