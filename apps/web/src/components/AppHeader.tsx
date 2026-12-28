import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  ArrowSquareOutIcon,
  CaretDownIcon,
  CheckIcon,
  ListIcon,
  XIcon,
} from "@phosphor-icons/react";
import { goBack, Link } from "../routing/router";

interface MarketingHeaderProps {
  onNavigate: (to: string) => void;
  onJump?: (id: string) => void;
}

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function RouteBreadcrumbs({
  items,
  backTo,
  backLabel = "Back",
  onNavigate,
}: {
  items: BreadcrumbItem[];
  backTo: string;
  backLabel?: string;
  onNavigate: (to: string) => void;
}) {
  return (
    <div className="gr-breadcrumb-bar">
      <button
        type="button"
        className="gr-inline-link"
        onClick={() => goBack(backTo)}
      >
        <ArrowLeftIcon size={14} weight="regular" aria-hidden="true" />
        {backLabel}
      </button>
      <nav aria-label="Breadcrumb" className="gr-breadcrumbs">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <span key={`${item.label}-${idx}`} className="gr-breadcrumb-item">
              {idx > 0 && <span aria-hidden="true" className="gr-breadcrumb-sep">/</span>}
              {item.to && !isLast ? (
                <Link to={item.to} onNavigate={onNavigate} className="gr-breadcrumb-link">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={isLast ? "page" : undefined} className="gr-breadcrumb-current">
                  {item.label}
                </span>
              )}
            </span>
          );
        })}
      </nav>
    </div>
  );
}

export function BrandMark() {
  return (
    <span className="gr-brand-mark" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 64 64" fill="none">
        <defs>
          <linearGradient id="gr-bm-gap" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FAF0DF" />
            <stop offset="55%" stopColor="#F0CFA0" />
            <stop offset="100%" stopColor="#C99763" />
          </linearGradient>
          <linearGradient id="gr-bm-left" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#31363A" />
            <stop offset="100%" stopColor="#556066" />
          </linearGradient>
          <linearGradient id="gr-bm-right" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#EDD9BC" />
            <stop offset="100%" stopColor="#A69680" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="14" fill="#0B0D10" />
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="13"
          stroke="#F0CFA0"
          strokeOpacity="0.34"
          strokeWidth="2"
        />
        <rect x="13" y="13" width="15" height="38" rx="2.5" fill="url(#gr-bm-left)" />
        <rect x="30.5" y="13" width="6" height="38" rx="1.5" fill="url(#gr-bm-gap)" />
        <rect x="39" y="19" width="12" height="32" rx="2.5" fill="url(#gr-bm-right)" />
      </svg>
    </span>
  );
}

export function MarketingHeader({ onNavigate, onJump }: MarketingHeaderProps) {
  const handleJump = (id: string) => {
    if (onJump) {
      onJump(id);
    } else {
      onNavigate("/");
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  };

  return (
    <header className="gr-nav-wrap">
      <nav className="gr-nav" aria-label="Primary">
        <Link
          to="/"
          onNavigate={(to) => {
            onNavigate(to);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="gr-brand"
        >
          <BrandMark />
          Grantis
        </Link>

        <div className="gr-nav-pills">
          <button type="button" className="gr-nav-pill" onClick={() => handleJump("solution")}>
            How it works
          </button>
          <button type="button" className="gr-nav-pill" onClick={() => handleJump("proof")}>
            Proof
          </button>
          <button type="button" className="gr-nav-pill" onClick={() => handleJump("faq")}>
            FAQ
          </button>
          <Link to="/app/tickets" onNavigate={onNavigate} className="gr-nav-pill">
            My tickets
          </Link>
          <Link to="/docs" onNavigate={onNavigate} className="gr-nav-pill">
            Docs
          </Link>
        </div>

        <div className="gr-nav-actions">
          <Link to="/r" onNavigate={onNavigate} className="gr-btn-ghost">
            Find my receipt
          </Link>
          <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-copper">
            Try the checkout
          </Link>
          <Link to="/connect" onNavigate={onNavigate} className="gr-btn-ghost">
            Sign in
            <ArrowSquareOutIcon size={14} weight="regular" aria-hidden="true" />
          </Link>
        </div>
      </nav>
    </header>
  );
}

interface WorkspaceHeaderProps {
  workspace: "tickets" | "studio";
  activeSection?: "queue" | "ticket" | "registry" | "settings";
  onNavigate: (to: string) => void;
  connectedWallet: string | null;
  connectedChainLabel: string | null;
  freighterAddress: string | null;
  onConnectEvm: () => void;
  onConnectFreighter: () => void;
}

export function WorkspaceHeader({
  workspace,
  activeSection = "queue",
  onNavigate,
  connectedWallet,
  connectedChainLabel,
  freighterAddress,
  onConnectEvm,
  onConnectFreighter,
}: WorkspaceHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  return (
    <header className="gr-nav-wrap gr-nav-wrap-app">
      <nav className="gr-nav" aria-label="Workspace">
        <div style={{ display: "flex", alignItems: "center", gap: 14, justifySelf: "start" }}>
          <Link to="/" onNavigate={onNavigate} className="gr-brand">
            <BrandMark />
            Grantis
          </Link>

          <div className="gr-ws-menu-wrap" ref={menuRef}>
            <button
              type="button"
              className="gr-workspace-switch"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              title="Choose workspace"
            >
              <span>
                Workspace:{" "}
                <strong>{workspace === "studio" ? "Studio · @studio" : "My tickets"}</strong>
              </span>
              <CaretDownIcon
                size={14}
                weight="regular"
                aria-hidden="true"
                style={{
                  transform: menuOpen ? "rotate(180deg)" : "rotate(0deg)",
                  transition: "transform 140ms ease",
                }}
              />
            </button>

            {menuOpen && (
              <div className="gr-ws-menu" role="menu" aria-label="Workspaces">
                <div className="gr-ws-menu-label">Workspaces</div>
                <Link
                  to="/app/tickets"
                  role="menuitem"
                  className={`gr-ws-menu-item${workspace === "tickets" ? " active" : ""}`}
                  onNavigate={(to) => {
                    setMenuOpen(false);
                    onNavigate(to);
                  }}
                >
                  <span>
                    <strong>My tickets</strong>
                    <small>Buyer receipts &amp; passes</small>
                  </span>
                  {workspace === "tickets" && <CheckIcon size={14} aria-hidden="true" />}
                </Link>
                <Link
                  to="/app/studio"
                  role="menuitem"
                  className={`gr-ws-menu-item${workspace === "studio" ? " active" : ""}`}
                  onNavigate={(to) => {
                    setMenuOpen(false);
                    onNavigate(to);
                  }}
                >
                  <span>
                    <strong>Studio · @studio</strong>
                    <small>Queue, Split Ticket, Registry</small>
                  </span>
                  {workspace === "studio" && <CheckIcon size={14} aria-hidden="true" />}
                </Link>
                <div className="gr-ws-menu-sep" role="separator" />
                <Link
                  to="/@studio"
                  role="menuitem"
                  className="gr-ws-menu-item"
                  onNavigate={(to) => {
                    setMenuOpen(false);
                    onNavigate(to);
                  }}
                >
                  <span>
                    <strong>Public /@studio</strong>
                    <small>Buyer checkout preview</small>
                  </span>
                </Link>
                <Link
                  to="/connect"
                  role="menuitem"
                  className="gr-ws-menu-item"
                  onNavigate={(to) => {
                    setMenuOpen(false);
                    onNavigate(to);
                  }}
                >
                  <span>
                    <strong>Sign in / switch wallet</strong>
                    <small>Privy, EVM, or Varial (Freighter)</small>
                  </span>
                </Link>
                <Link
                  to="/docs"
                  role="menuitem"
                  className="gr-ws-menu-item"
                  onNavigate={(to) => {
                    setMenuOpen(false);
                    onNavigate(to);
                  }}
                >
                  <span>
                    <strong>Docs &amp; SDK</strong>
                    <small>Guides, API, and @grantis-stellar/sdk</small>
                  </span>
                </Link>
              </div>
            )}
          </div>
        </div>

        <div className="gr-nav-pills">
          {workspace === "studio" ? (
            <>
              <Link
                to="/app/studio"
                onNavigate={onNavigate}
                className={`gr-nav-pill${activeSection === "queue" ? " active" : ""}`}
                aria-current={activeSection === "queue" ? "page" : undefined}
              >
                Queue
              </Link>
              <Link
                to="/app/studio/ticket"
                onNavigate={onNavigate}
                className={`gr-nav-pill${activeSection === "ticket" ? " active" : ""}`}
                aria-current={activeSection === "ticket" ? "page" : undefined}
              >
                Split Ticket
              </Link>
              <Link
                to="/app/studio/registry"
                onNavigate={onNavigate}
                className={`gr-nav-pill${activeSection === "registry" ? " active" : ""}`}
                aria-current={activeSection === "registry" ? "page" : undefined}
              >
                Handle Registry
              </Link>
              <Link
                to="/app/studio/settings"
                onNavigate={onNavigate}
                className={`gr-nav-pill${activeSection === "settings" ? " active" : ""}`}
                aria-current={activeSection === "settings" ? "page" : undefined}
              >
                Settings
              </Link>
              <Link
                to="/@studio"
                onNavigate={onNavigate}
                className="gr-nav-pill"
              >
                Public /@studio
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/app/tickets"
                onNavigate={onNavigate}
                className="gr-nav-pill active"
                aria-current="page"
              >
                My tickets
              </Link>
              <Link
                to="/@studio"
                onNavigate={onNavigate}
                className="gr-nav-pill"
              >
                Buy @studio pass
              </Link>
              <Link
                to="/r"
                onNavigate={onNavigate}
                className="gr-nav-pill"
              >
                Open receipt
              </Link>
            </>
          )}
        </div>

        <div className="gr-nav-actions">
          <button type="button" className="gr-btn-ghost" onClick={onConnectEvm}>
            {connectedWallet
              ? `${connectedChainLabel ?? "EVM"}: ${connectedWallet.slice(0, 6)}…`
              : "Connect EVM wallet"}
          </button>
          <button type="button" className="gr-btn-ghost" onClick={onConnectFreighter}>
            {freighterAddress
              ? `Stellar: ${freighterAddress.slice(0, 5)}…`
              : "Connect Stellar wallet"}
          </button>
        </div>

        <button
          type="button"
          className="gr-ws-mobile-toggle"
          aria-expanded={mobileDrawerOpen}
          aria-controls="gr-ws-mobile-drawer"
          aria-label={mobileDrawerOpen ? "Close studio menu" : "Open studio menu"}
          onClick={() => setMobileDrawerOpen((v) => !v)}
        >
          {mobileDrawerOpen ? <XIcon size={18} aria-hidden="true" /> : <ListIcon size={18} aria-hidden="true" />}
          <span>Menu</span>
        </button>
      </nav>

      {mobileDrawerOpen && (
        <div id="gr-ws-mobile-drawer" className="gr-ws-mobile-drawer">
          <div className="gr-ws-mobile-links">
            {workspace === "studio" ? (
              <>
                <Link
                  to="/app/studio"
                  onNavigate={(to) => { setMobileDrawerOpen(false); onNavigate(to); }}
                  className={`gr-ws-mobile-link${activeSection === "queue" ? " active" : ""}`}
                >
                  Queue
                </Link>
                <Link
                  to="/app/studio/ticket"
                  onNavigate={(to) => { setMobileDrawerOpen(false); onNavigate(to); }}
                  className={`gr-ws-mobile-link${activeSection === "ticket" ? " active" : ""}`}
                >
                  Split Ticket
                </Link>
                <Link
                  to="/app/studio/registry"
                  onNavigate={(to) => { setMobileDrawerOpen(false); onNavigate(to); }}
                  className={`gr-ws-mobile-link${activeSection === "registry" ? " active" : ""}`}
                >
                  Handle Registry
                </Link>
                <Link
                  to="/app/studio/settings"
                  onNavigate={(to) => { setMobileDrawerOpen(false); onNavigate(to); }}
                  className={`gr-ws-mobile-link${activeSection === "settings" ? " active" : ""}`}
                >
                  Settings
                </Link>
                <Link
                  to="/@studio"
                  onNavigate={(to) => { setMobileDrawerOpen(false); onNavigate(to); }}
                  className="gr-ws-mobile-link"
                >
                  Public /@studio
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/app/tickets"
                  onNavigate={(to) => { setMobileDrawerOpen(false); onNavigate(to); }}
                  className="gr-ws-mobile-link active"
                >
                  My tickets
                </Link>
                <Link
                  to="/@studio"
                  onNavigate={(to) => { setMobileDrawerOpen(false); onNavigate(to); }}
                  className="gr-ws-mobile-link"
                >
                  Buy @studio pass
                </Link>
                <Link
                  to="/r"
                  onNavigate={(to) => { setMobileDrawerOpen(false); onNavigate(to); }}
                  className="gr-ws-mobile-link"
                >
                  Find my receipt
                </Link>
              </>
            )}
          </div>
          <div className="gr-ws-mobile-wallets">
            <button
              type="button"
              className="gr-btn-ghost"
              onClick={() => { setMobileDrawerOpen(false); onConnectEvm(); }}
            >
              {connectedWallet
                ? `EVM: ${connectedWallet.slice(0, 6)}…${connectedWallet.slice(-4)}`
                : "Connect EVM wallet"}
            </button>
            <button
              type="button"
              className="gr-btn-ghost"
              onClick={() => { setMobileDrawerOpen(false); onConnectFreighter(); }}
            >
              {freighterAddress
                ? `Stellar: ${freighterAddress.slice(0, 5)}…${freighterAddress.slice(-4)}`
                : "Connect Stellar wallet"}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
