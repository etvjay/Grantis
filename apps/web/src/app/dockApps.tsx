import { useEffect, useState, type FormEvent } from "react";
import { CheckIcon, CopyIcon, LinkIcon, ReceiptIcon, ShieldCheckIcon, TrayIcon } from "@phosphor-icons/react";
import type { DockApp } from "../landing/Dock";
import { Link } from "../routing/router";
import { ClaimName } from "./ClaimName";
import { checkoutPath, useCopy } from "./Dashboard";
import { useMyName } from "./useMyName";

type Go = { onNavigate: (to: string) => void };

function CheckoutLink({ studio, onNavigate }: Go & { studio: string | null }) {
  const { name, claim } = useMyName(studio);
  const path = checkoutPath(studio, name);
  const url = `${window.location.origin}${path}`;
  const { copied, copy } = useCopy(url);
  const [code, setCode] = useState("");
  useEffect(() => {
    let live = true;
    void import("qrcode")
      .then(({ default: QR }) => QR.toString(url, { type: "svg", margin: 1, color: { dark: "#17130b", light: "#f4efe6" } }))
      .then((svg) => live && setCode(svg))
      .catch(() => {}); // The link and the button still work without it.
    return () => {
      live = false;
    };
  }, [url]);

  return (
    <>
      <p className="lg-window-lead">
        {studio
          ? "Anyone who opens this pays you. Their 10 USDC waits in escrow until you answer."
          : "This is the official @studio checkout. Connect a Stellar wallet to get a link that pays you."}
      </p>
      <div className="ap-link">
        {code && <div role="img" aria-label="QR code for this checkout link" dangerouslySetInnerHTML={{ __html: code }} />}
        <code>{url}</code>
      </div>
      {studio && !name && <ClaimName onClaim={claim} />}
      <div className="lg-row">
        <button type="button" className="lg-btn lg-btn-gold ap-with-icon" onClick={() => void copy()}>
          {copied ? <CheckIcon size={15} aria-hidden="true" /> : <CopyIcon size={15} aria-hidden="true" />}
          {copied ? "Copied" : "Copy the link"}
        </button>
        <Link to={path} onNavigate={onNavigate} className="lg-btn">
          Open it
        </Link>
      </div>
    </>
  );
}

function FindReceipt({ onNavigate }: Go) {
  const [text, setText] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const id = text.trim().replace(/^.*\/r\//, "");
    if (id) onNavigate(`/r/${id}`);
  };
  return (
    <form onSubmit={submit}>
      <p className="lg-window-lead">Paste a receipt link or an order number. Anyone can look, with no wallet.</p>
      <label className="ap-field">
        Receipt link or number
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="esc_… or xesc_…" autoComplete="off" spellCheck={false} />
      </label>
      <div className="lg-row">
        <button type="submit" className="lg-btn lg-btn-gold" disabled={!text.trim()}>
          Open the receipt
        </button>
      </div>
    </form>
  );
}

/** The dashboard's dock: two rooms and two tools. */
export function dashboardApps({
  tab,
  sample,
  studio,
  onNavigate,
}: Go & { tab: "orders" | "passes" | null; sample: boolean; studio: string | null }): DockApp[] {
  const base = sample ? "/app/sample" : "/app";
  return [
    { id: "orders", label: "Orders", short: "Orders", Icon: TrayIcon, sound: "studio", here: tab === "orders", go: () => onNavigate(base) },
    { id: "passes", label: "My passes", short: "Passes", Icon: ShieldCheckIcon, sound: "follow", here: tab === "passes", go: () => onNavigate(`${base}/passes`) },
    { id: "link", label: "Your checkout link", short: "Link", Icon: LinkIcon, sound: "checkout", body: <CheckoutLink studio={studio} onNavigate={onNavigate} /> },
    { id: "receipt", label: "Find a receipt", short: "Receipts", Icon: ReceiptIcon, sound: "receipt", body: <FindReceipt onNavigate={onNavigate} /> },
  ];
}
