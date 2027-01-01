import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import {
  CheckIcon,
  CircleIcon,
  ClockIcon,
  CopyIcon,
  InfoIcon,
  MinusCircleIcon,
  ShieldCheckIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { StudioOrder } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk, type Live } from "../desk/Desk";
import { clock, shortWallet, standing, type Tone } from "../desk/text";

export function Head({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="ws-head">
      <div>
        <h1>{title}</h1>
        {note && <p>{note}</p>}
      </div>
      {children && <div className="ws-acts">{children}</div>}
    </header>
  );
}

export function Card({ title, aside, children, className = "" }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`ws-card ${className}`}>
      {title && (
        <div className="ws-card-head">
          <h2>{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

const TONE_ICON = { wait: ClockIcon, good: ShieldCheckIcon, done: MinusCircleIcon, bad: WarningCircleIcon } as const;
/** A status in words, with a shape as well as a colour. */
export function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  const Icon = TONE_ICON[tone];
  return (
    <span className="ws-tag" data-tone={tone}>
      <Icon size={14} weight="bold" aria-hidden="true" />
      {children}
    </span>
  );
}

export function OrderTag({ order }: { order: StudioOrder }) {
  const { now } = useDesk();
  const { text, tone } = standing(order, now);
  return <Tag tone={tone}>{text}</Tag>;
}

export function Stat({ label, value, unit, note, to }: { label: string; value: string; unit?: string; note?: string; to?: string }) {
  const { go } = useDesk();
  const body = (
    <>
      <span>{label}</span>
      <strong>
        {value}
        {unit && <small>{unit}</small>}
      </strong>
      {note && <em>{note}</em>}
    </>
  );
  return to ? (
    <Link to={to} onNavigate={go} className="ws-stat">
      {body}
    </Link>
  ) : (
    <div className="ws-stat">{body}</div>
  );
}

/** Someone: their @name if they have one, their wallet if not. */
export function Who({ name, wallet }: { name?: string | null; wallet: string }) {
  return (
    <span className="ws-who" title={wallet}>
      <i aria-hidden="true">{(name ?? wallet.replace(/^0x/, "")).slice(0, 1).toUpperCase()}</i>
      <span>
        <strong>{name ? `@${name}` : shortWallet(wallet)}</strong>
        {name && <small>{shortWallet(wallet)}</small>}
      </span>
    </span>
  );
}

export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      window.setTimeout(() => setCopied(null), 1_800);
    } catch {
      // The browser said no. Nothing was copied, so nothing says it was.
    }
  };
  return { copied, copy };
}

export function CopyButton({ text, children, gold }: { text: string; children: ReactNode; gold?: boolean }) {
  const { copied, copy } = useCopy();
  return (
    <button type="button" className={`lg-btn lg-btn-sm ap-with-icon${gold ? " lg-btn-gold" : ""}`} onClick={() => void copy(text)}>
      {copied ? <CheckIcon size={15} aria-hidden="true" /> : <CopyIcon size={15} aria-hidden="true" />}
      {copied ? "Copied" : children}
    </button>
  );
}

/** Nothing here yet, and the one thing to do about it. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="ws-empty">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** What went wrong with one action, next to the button that started it. */
export function Problem({ for: key }: { for: string }) {
  const { problem } = useDesk();
  if (problem?.key !== key) return null;
  return (
    <p className="ws-problem" role="alert">
      <WarningCircleIcon size={16} aria-hidden="true" />
      {problem.text}
    </p>
  );
}

/** A button that sends something, and says what it's waiting for. */
export function ActButton({
  id,
  children,
  doing = "Sending…",
  kind = "plain",
  disabled,
  onClick,
  type = "button",
}: {
  /** Matches the key given to `act`. */
  id: string;
  children: ReactNode;
  doing?: string;
  kind?: "gold" | "plain" | "small" | "gold-small";
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  const { busy, quiet } = useDesk();
  const mine = busy === id;
  const small = kind.endsWith("small") ? " lg-btn-sm" : "";
  return (
    <button
      type={type}
      data-quiet
      className={`lg-btn${small}${kind.startsWith("gold") ? " lg-btn-gold" : ""}`}
      disabled={disabled || busy !== null}
      onClick={onClick}
    >
      {mine ? (quiet ? doing : "Check your wallet…") : children}
    </button>
  );
}

/** Waiting, failed, or the real thing. */
export function Loaded<T>({ live, what, children }: { live: Live<T>; what: string; children: (data: T) => ReactNode }) {
  if (live.data) return <>{children(live.data)}</>;
  if (live.phase === "failed") {
    return (
      <Empty title="Can’t check right now">
        <p>Stellar didn’t answer, so we won’t guess. Everything is safe where it is.</p>
        <button type="button" className="lg-btn lg-btn-gold" onClick={() => void live.refresh()}>
          Try again
        </button>
      </Empty>
    );
  }
  return (
    <div className="ws-loading" role="status">
      <span className="lg-sr">{`Reading ${what} from Stellar`}</span>
      <i />
      <i />
      <i />
    </div>
  );
}

export function Freshness({ live }: { live: Live<unknown> }) {
  const { sample } = useDesk();
  const [busy, setBusy] = useState(false);
  if (sample) return null;
  return (
    <p className="ws-fresh">
      {live.stale ? "We couldn’t reach Stellar just now, so this may be out of date. " : "Read straight from Stellar. "}
      {live.readAt && `Checked at ${clock(live.readAt)}. `}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void live.refresh().finally(() => setBusy(false));
        }}
      >
        {busy ? "Checking…" : "Check again"}
      </button>
    </p>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="ws-note">
      <InfoIcon size={16} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function Field({
  label,
  hint,
  problem,
  children,
}: {
  label: string;
  hint?: ReactNode;
  problem?: string | null;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const id = useId();
  const described = hint || problem ? `${id}-hint` : undefined;
  return (
    <div className="ws-field">
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-describedby": described, "aria-invalid": problem ? true : undefined })}
      {(hint || problem) && (
        <small id={described} data-problem={problem ? "" : undefined}>
          {problem ?? hint}
        </small>
      )}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (on: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="ws-toggle">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden="true" />
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

/** A panel for one job, above the page. Escape and the backdrop close it, and focus goes back. */
export function Sheet({
  title,
  onClose,
  children,
  wide,
  onSubmit,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  onSubmit?: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const id = useId();

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab" || !panel.current) return;
      const stops = [...panel.current.querySelectorAll<HTMLElement>("button, input, select, textarea, a[href]")].filter(
        (n) => !n.hasAttribute("disabled") && n.offsetParent,
      );
      const edge = e.shiftKey ? stops[0] : stops.at(-1);
      if (document.activeElement === edge || document.activeElement === panel.current) {
        e.preventDefault();
        (e.shiftKey ? stops.at(-1) : stops[0])?.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      before?.focus();
    };
  }, []);

  const Body = onSubmit ? "form" : "div";
  return createPortal(
    <motion.div
      className="lg-root ws-ui ws-sheet-wrap"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className="ws-sheet"
        data-wide={wide || undefined}
        initial={{ y: 28, scale: 0.98 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 34 }}
      >
        <div className="ws-sheet-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="lg-icon-btn" aria-label="Close" onClick={onClose}>
            <XIcon size={16} aria-hidden="true" />
          </button>
        </div>
        <Body
          className="ws-sheet-body"
          {...(onSubmit && {
            onSubmit: (e: FormEvent) => {
              e.preventDefault();
              onSubmit();
            },
          })}
        >
          {children}
        </Body>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

/** A QR code drawn as one shape, so it stays sharp at any size. */
export function Qr({ text, label }: { text: string; label: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let live = true;
    void import("qrcode")
      .then(({ default: QR }) =>
        QR.toString(text, { type: "svg", margin: 2, errorCorrectionLevel: "L", color: { dark: "#17130b", light: "#fbf7ef" } }),
      )
      .then((made) => live && setSvg(made))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [text]);
  return <div className="ws-qr" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function Steps({ steps }: { steps: { done: boolean; title: string; body: string; action?: ReactNode }[] }) {
  return (
    <ol className="ws-steps">
      {steps.map((s) => (
        <li key={s.title} data-done={s.done || undefined}>
          {s.done ? <CheckIcon size={15} weight="bold" aria-label="Done" /> : <CircleIcon size={15} aria-label="To do" />}
          <span>
            <strong>{s.title}</strong>
            <small>{s.body}</small>
          </span>
          {!s.done && s.action}
        </li>
      ))}
    </ol>
  );
}
