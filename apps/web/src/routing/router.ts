import { useCallback, useEffect, useState } from "react";

export type AppRoute =
  | { kind: "home" }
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

export function parseRoute(pathname: string, search: string): AppRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(search);

  if (clean === "/") return { kind: "home" };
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
  if (replace) {
    window.history.replaceState({}, "", to);
  } else {
    window.history.pushState({}, "", to);
  }
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
}

export function useAppRoute() {
  const [loc, setLoc] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }));

  useEffect(() => {
    const onPop = () => {
      const legacy = normalizeLegacyPath(window.location.pathname);
      if (legacy) {
        window.history.replaceState({}, "", legacy + window.location.search);
      }
      setLoc({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    };
    const legacy = normalizeLegacyPath(window.location.pathname);
    if (legacy) {
      window.history.replaceState({}, "", legacy + window.location.search);
      setLoc({ pathname: legacy, search: window.location.search });
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const route = parseRoute(loc.pathname, loc.search);

  useEffect(() => {
    if (route.kind === "app-resolve") {
      navigateTo(getLastWorkspace(), true);
    } else if (route.kind === "app-tickets") {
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
