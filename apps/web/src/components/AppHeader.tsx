import { ArrowSquareOutIcon, CaretDownIcon } from "@phosphor-icons/react";

interface MarketingHeaderProps {
  onNavigate: (to: string) => void;
  onJump?: (id: string) => void;
}

export function BrandMark() {
  return (
    <span className="gr-brand-mark" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path
          d="M3 5.5L8 2.5L13 5.5V10.5L8 13.5L3 10.5V5.5Z"
          stroke="currentColor"
          strokeWidth="1.35"
        />
        <line x1="5" y1="6.8" x2="10" y2="6.8" stroke="#e0713a" strokeWidth="1.5" />
        <line x1="5" y1="9.6" x2="8.5" y2="9.6" stroke="#a1d5df" strokeWidth="1.5" />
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
        <button
          type="button"
          className="gr-brand"
          onClick={() => {
            onNavigate("/");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <BrandMark />
          Grantis
        </button>

        <div className="gr-nav-pills">
          <button type="button" className="gr-nav-pill" onClick={() => handleJump("problem")}>
            Problem
          </button>
          <button type="button" className="gr-nav-pill" onClick={() => handleJump("solution")}>
            How it works
          </button>
          <button type="button" className="gr-nav-pill" onClick={() => handleJump("offers")}>
            Features
          </button>
          <button type="button" className="gr-nav-pill" onClick={() => handleJump("proof")}>
            Proof
          </button>
          <button type="button" className="gr-nav-pill" onClick={() => handleJump("faq")}>
            FAQ
          </button>
        </div>

        <div className="gr-nav-actions">
          <button
            type="button"
            className="gr-btn-ghost"
            onClick={() => onNavigate("/r")}
          >
            Open receipt
          </button>
          <button
            type="button"
            className="gr-btn-copper"
            onClick={() => onNavigate("/@studio")}
          >
            Try @studio
          </button>
          <button
            type="button"
            className="gr-btn-ghost"
            onClick={() => onNavigate("/connect")}
          >
            Workspace
            <ArrowSquareOutIcon size={14} weight="regular" aria-hidden="true" />
          </button>
        </div>
      </nav>
    </header>
  );
}

interface WorkspaceHeaderProps {
  workspace: "tickets" | "studio";
  onNavigate: (to: string) => void;
  connectedWallet: string | null;
  connectedChainLabel: string | null;
  freighterAddress: string | null;
  onConnectEvm: () => void;
  onConnectFreighter: () => void;
}

export function WorkspaceHeader({
  workspace,
  onNavigate,
  connectedWallet,
  connectedChainLabel,
  freighterAddress,
  onConnectEvm,
  onConnectFreighter,
}: WorkspaceHeaderProps) {
  return (
    <header className="gr-nav-wrap gr-nav-wrap-app">
      <nav className="gr-nav" aria-label="Workspace">
        <div style={{ display: "flex", alignItems: "center", gap: 14, justifySelf: "start" }}>
          <button type="button" className="gr-brand" onClick={() => onNavigate("/")}>
            <BrandMark />
            Grantis
          </button>

          <button
            type="button"
            className="gr-workspace-switch"
            onClick={() =>
              onNavigate(workspace === "studio" ? "/app/tickets" : "/app/studio")
            }
            title="Switch workspace (does not change your wallet or signer permissions)"
          >
            <span>
              Workspace:{" "}
              <strong>{workspace === "studio" ? "Studio · @studio" : "My tickets"}</strong>
            </span>
            <CaretDownIcon size={14} weight="regular" aria-hidden="true" />
          </button>
        </div>

        <div className="gr-nav-pills">
          {workspace === "studio" ? (
            <>
              <button
                type="button"
                className="gr-nav-pill active"
                onClick={() => onNavigate("/app/studio")}
              >
                Queue
              </button>
              <button
                type="button"
                className="gr-nav-pill"
                onClick={() => onNavigate("/app/studio/ticket")}
              >
                Split Ticket
              </button>
              <button
                type="button"
                className="gr-nav-pill"
                onClick={() => onNavigate("/app/studio/registry")}
              >
                Handle Registry
              </button>
              <button
                type="button"
                className="gr-nav-pill"
                onClick={() => onNavigate("/@studio")}
              >
                Public /@studio
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="gr-nav-pill active"
                onClick={() => onNavigate("/app/tickets")}
              >
                My tickets
              </button>
              <button
                type="button"
                className="gr-nav-pill"
                onClick={() => onNavigate("/@studio")}
              >
                Buy @studio pass
              </button>
              <button
                type="button"
                className="gr-nav-pill"
                onClick={() => onNavigate("/r")}
              >
                Open receipt
              </button>
            </>
          )}
        </div>

        <div className="gr-nav-actions">
          <button type="button" className="gr-btn-ghost" onClick={onConnectEvm}>
            {connectedWallet
              ? `${connectedChainLabel ?? "EVM"}: ${connectedWallet.slice(0, 6)}…`
              : "Connect EVM"}
          </button>
          <button type="button" className="gr-btn-ghost" onClick={onConnectFreighter}>
            {freighterAddress
              ? `Varial: ${freighterAddress.slice(0, 5)}…`
              : "Varial (Freighter)"}
          </button>
        </div>
      </nav>
    </header>
  );
}
