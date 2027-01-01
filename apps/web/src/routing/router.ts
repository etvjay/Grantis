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
  /** A studio's page, or one of its passes. */
  | { kind: "front"; handle: string; slug: string | null }
  /** A payment on its way from another chain. */
  | { kind: "travel"; chain: string; hash: string }
  /** Someone scanned an entry code with an ordinary camera. */
  | { kind: "entry" }
  /** One of a studio's orders, by its eight-letter code. */
  | { kind: "order"; code: string }
  | { kind: "receipt-lookup" }
  | { kind: "receipt"; orderId: string }
  | { kind: "connect"; returnTo: string | null }
  /**
   * The workspace. No space yet means the two doors. `at` is another studio this person works for,
   * and `sample` fills everything with made-up people, so it works with no wallet.
   */
  | { kind: "app"; space: "studio" | "me" | null; page: string; id: string | null; at: string | null; sample: boolean }
  | { kind: "not-found"; path: string };

const HANDLE_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;
let internalNavCount = 0;

export function isSafeReturnTo(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/app")) return null;
  if (raw.startsWith("//")) return null;
  return raw;
}

export function normalizeLegacyPath(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (/^\/pay\/@?[^/]+$/.test(clean)) {
    const h = clean.slice("/pay/".length).replace(/^@/, "").toLowerCase();
    return HANDLE_RE.test(h) ? `/@${h}` : null;
  }
  if (clean.startsWith("/ticket/")) {
    const id = clean.slice("/ticket/".length);
    return id ? `/r/${id}` : "/r";
  }
  if (clean === "/app/connect") return "/connect";
  if (clean === "/app/tickets" || clean === "/app/passes") return "/app/me";
  if (clean === "/app/sample/passes") return "/app/sample/me";
  if (clean === "/app/sample") return "/app/sample/studio";
  if (["/app/studio/settings", "/app/studio/registry"].includes(clean)) return "/app/studio/profile";
  if (clean === "/app/studio/ticket") return "/docs/experiments";
  return null;
}

function resolveCanonicalLocation(pathname: string, search: string) {
  const legacy = normalizeLegacyPath(pathname);
  return { pathname: legacy ?? pathname, search, changed: legacy !== null };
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
    if (!orderId) return { kind: "receipt-lookup" };
    const code = orderId.replace(/-/g, "");
    return /^[0-9A-Za-z]{8}$/.test(code) ? { kind: "order", code: code.toUpperCase() } : { kind: "receipt", orderId };
  }
  if (clean === "/e") return { kind: "entry" };
  const travel = /^\/pay\/([a-z-]+)\/(0x[0-9a-fA-F]{64})$/.exec(clean);
  if (travel) return { kind: "travel", chain: travel[1], hash: travel[2] };
  if (clean === "/connect") {
    return { kind: "connect", returnTo: isSafeReturnTo(params.get("returnTo")) };
  }
  const app = /^\/app(\/sample)?(?:\/(studio|me)(?:\/([a-z]+))?(?:\/([\w-]+))?)?$/.exec(clean);
  if (app) {
    const [, sample, space, page = "", id = null] = app;
    return { kind: "app", space: (space as "studio" | "me") ?? null, page, id, at: null, sample: Boolean(sample) };
  }
  const work = /^\/app\/at\/(G[A-Z2-7]{55})\/(orders|door)(?:\/(\w+))?$/.exec(clean);
  if (work) return { kind: "app", space: "studio", page: work[2], id: work[3] ?? null, at: work[1], sample: false };

  const front = /^\/@([^/]+)(?:\/([a-z0-9-]+))?$/.exec(clean);
  if (front && HANDLE_RE.test(front[1].toLowerCase())) {
    return { kind: "front", handle: front[1].toLowerCase(), slug: front[2] ?? null };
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

  const navigate = useCallback((to: string, replace = false) => {
    navigateTo(to, replace);
  }, []);

  return { route, navigate, pathname: loc.pathname };
}
