import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRightIcon,
  BookOpenTextIcon,
  CheckCircleIcon,
  CreditCardIcon,
  PathIcon,
  ReceiptIcon,
} from "@phosphor-icons/react";
import { Link } from "../routing/router";
import { APPROVED_RECEIPT_PATH, DECLINED_RECEIPT_PATH, ESCROW_ROUTER_URL, ORDERS } from "./content";
import type { DockApp } from "./Dock";
import { DropGroup } from "./Drop";
import { Gate } from "./Gate";
import { Segmented } from "./Segmented";
import type { AppSound } from "./sound";

type Go = { onNavigate: (to: string) => void };

function FollowOrder({ onNavigate }: Go) {
  const [which, setWhich] = useState<keyof typeof ORDERS>("approved");
  const [step, setStep] = useState(0);
  const order = ORDERS[which];
  const steps = useRef<HTMLOListElement>(null);

  const reveal = () => {
    setStep(1);
    // On short screens, let the gate finish opening before scrolling down to what happened.
    window.setTimeout(() => {
      const body = steps.current?.closest(".lg-window-body");
      body?.scrollTo({ top: body.scrollHeight, behavior: "smooth" });
    }, 1100);
  };

  return (
    <>
      <p className="lg-window-lead">
        Three orders that already ran on public test networks. Step through what happened and open
        each transaction. No wallet needed.
      </p>
      <Segmented
        label="Choose an order"
        value={which}
        onChange={(id) => {
          setWhich(id);
          setStep(0);
        }}
        options={[
          { id: "approved", label: ORDERS.approved.name },
          { id: "declined", label: ORDERS.declined.name },
          { id: "crossChain", label: ORDERS.crossChain.name },
        ]}
      />
      <Gate ending={step === 0 ? "held" : which === "crossChain" ? "declined" : which} />
      <ol className="lg-steps" ref={steps}>
        {order.steps.map((s, i) => (
          <li key={`${which}-${i}`} data-on={i <= step || undefined}>
            <h3>{s.title}</h3>
            <AnimatePresence initial={false}>
              {i <= step && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  style={{ overflow: "hidden" }}
                >
                  <p>{s.body}</p>
                  <a className="lg-link" href={s.href} target="_blank" rel="noreferrer">
                    {s.link}
                    <ArrowUpRightIcon size={13} aria-hidden="true" />
                  </a>
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        ))}
      </ol>
      <div className="lg-row">
        {step === 0 ? (
          <button type="button" className="lg-btn lg-btn-gold" onClick={reveal}>
            See what the studio did
          </button>
        ) : (
          <>
            <Link to={order.receipt} onNavigate={onNavigate} className="lg-btn lg-btn-gold">
              Open this receipt
            </Link>
            <button type="button" className="lg-btn" onClick={() => setStep(0)}>
              Play it again
            </button>
          </>
        )}
      </div>
    </>
  );
}

function Choices({ items, onNavigate }: Go & { items: { to: string; title: string; body: string }[] }) {
  return (
    <DropGroup className="lg-choices">
      {items.map((item) => (
        <Link key={item.to} to={item.to} onNavigate={onNavigate} data-drop>
          <strong>{item.title}</strong>
          <span>{item.body}</span>
        </Link>
      ))}
    </DropGroup>
  );
}

function AppBody({ id, onNavigate }: Go & { id: AppSound }) {
  switch (id) {
    case "follow":
      return <FollowOrder onNavigate={onNavigate} />;
    case "receipt":
      return (
        <>
          <p className="lg-window-lead">
            Every order has one public page that shows the payment and the pass separately. Anyone
            with the link can check it.
          </p>
          <Choices
            onNavigate={onNavigate}
            items={[
              {
                to: APPROVED_RECEIPT_PATH,
                title: "Approved receipt",
                body: "Paid, approved, and showing its 30-day pass.",
              },
              {
                to: DECLINED_RECEIPT_PATH,
                title: "Declined receipt",
                body: "Full 10 USDC refunded and no pass issued.",
              },
              { to: "/r", title: "Find my receipt", body: "Look one up by its order number." },
            ]}
          />
        </>
      );
    case "checkout":
      return (
        <>
          <p className="lg-window-lead">
            Pay 10 test USDC to @studio from a Stellar testnet wallet. Your money waits in escrow
            until the studio decides.
          </p>
          <dl className="lg-facts">
            <div>
              <dt>Price</dt>
              <dd>10 USDC (test)</dd>
            </div>
            <div>
              <dt>You need</dt>
              <dd>A Stellar test wallet. The checkout can fill it for you</dd>
            </div>
            <div>
              <dt>Or pay from</dt>
              <dd>Base, Avalanche or Ethereum test networks</dd>
            </div>
          </dl>
          <div className="lg-row">
            <Link to="/@studio" onNavigate={onNavigate} className="lg-btn lg-btn-gold">
              Open the checkout
            </Link>
          </div>
        </>
      );
    case "studio":
      return (
        <>
          <p className="lg-window-lead">
            Where a studio sees paid orders and decides. Any test wallet can be a studio: connect
            one, share its checkout link, and pay it from another.
          </p>
          <Gate ending="held" />
          <div className="lg-row">
            <Link to="/app" onNavigate={onNavigate} className="lg-btn lg-btn-gold">
              Connect a wallet
            </Link>
            <Link to="/app/sample" onNavigate={onNavigate} className="lg-btn">
              Try it with samples
            </Link>
          </div>
        </>
      );
    case "docs":
      return (
        <>
          <p className="lg-window-lead">
            Run a whole order from your terminal, or try both sides in your browser. Then put it in
            your own app.
          </p>
          <Choices
            onNavigate={onNavigate}
            items={[
              { to: "/docs/quickstart", title: "Run your first order", body: "One short script, about 2 minutes." },
              { to: "/docs/try-it", title: "Try both sides", body: "Two wallets and no code, about 5 minutes." },
              { to: "/docs/sdk", title: "SDK reference", body: "Every function, with examples you can run." },
            ]}
          />
          <a className="lg-link" href={ESCROW_ROUTER_URL} target="_blank" rel="noreferrer">
            Escrow contract on stellar.expert
            <ArrowUpRightIcon size={13} aria-hidden="true" />
          </a>
        </>
      );
  }
}

const ICONS = [
  { id: "follow", label: "Follow a real order", short: "Follow", Icon: PathIcon },
  { id: "receipt", label: "Live receipts", short: "Receipts", Icon: ReceiptIcon },
  { id: "checkout", label: "Try the checkout", short: "Checkout", Icon: CreditCardIcon },
  { id: "studio", label: "Studio queue", short: "Studio", Icon: CheckCircleIcon },
  { id: "docs", label: "Docs and SDK", short: "Docs", Icon: BookOpenTextIcon },
] as const;

/** The landing page's dock. */
export const landingApps = (onNavigate: (to: string) => void): DockApp[] =>
  ICONS.map((icon) => ({
    ...icon,
    sound: icon.id,
    body: <AppBody id={icon.id} onNavigate={onNavigate} />,
  }));
