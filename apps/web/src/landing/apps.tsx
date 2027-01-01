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
import { APPROVED_RECEIPT_PATH, DECLINED_RECEIPT_PATH, ORDERS, STUDIO_CONTRACT_URL } from "./content";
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
            See what happened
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
                body: "Paid, approved, and already used at the door.",
              },
              {
                to: DECLINED_RECEIPT_PATH,
                title: "Declined receipt",
                body: "Full 10 USDC refunded and no pass issued.",
              },
              { to: "/r", title: "Find my receipt", body: "Look one up by its eight-letter code." },
            ]}
          />
        </>
      );
    case "checkout":
      return (
        <>
          <p className="lg-window-lead">
            Ask for a place at Northstar, our example studio. Your test money waits in the contract
            until someone says yes, and comes back if nobody does.
          </p>
          <dl className="lg-facts">
            <div>
              <dt>Price</dt>
              <dd>Free to 15 USDC, in test money</dd>
            </div>
            <div>
              <dt>You need</dt>
              <dd>Nothing. The page makes you a test wallet and fills it</dd>
            </div>
            <div>
              <dt>Or pay from</dt>
              <dd>Base, Avalanche or Ethereum test networks</dd>
            </div>
          </dl>
          <div className="lg-row">
            <Link to="/@northstar" onNavigate={onNavigate} className="lg-btn lg-btn-gold">
              See the studio
            </Link>
          </div>
        </>
      );
    case "studio":
      return (
        <>
          <p className="lg-window-lead">
            Open a studio in a minute: a name, a pass, a link. No wallet? The app makes you a test
            one, and a second one to buy from yourself.
          </p>
          <Gate ending="held" />
          <div className="lg-row">
            <Link to="/app/studio" onNavigate={onNavigate} className="lg-btn lg-btn-gold">
              Open a studio
            </Link>
            <Link to="/app/sample/studio" onNavigate={onNavigate} className="lg-btn">
              Look around a sample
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
              { to: "/docs/try-it", title: "Try both sides", body: "On your phone if you like, in about two minutes." },
              { to: "/docs/sdk", title: "SDK reference", body: "Every function, with examples you can run." },
            ]}
          />
          <a className="lg-link" href={STUDIO_CONTRACT_URL} target="_blank" rel="noreferrer">
            The contract on stellar.expert
            <ArrowUpRightIcon size={13} aria-hidden="true" />
          </a>
        </>
      );
  }
}

const ICONS = [
  { id: "follow", label: "Follow a real order", short: "Follow", Icon: PathIcon },
  { id: "receipt", label: "Live receipts", short: "Receipts", Icon: ReceiptIcon },
  { id: "checkout", label: "Ask for a place", short: "Checkout", Icon: CreditCardIcon },
  { id: "studio", label: "Run a studio", short: "Studio", Icon: CheckCircleIcon },
  { id: "docs", label: "Docs and SDK", short: "Docs", Icon: BookOpenTextIcon },
] as const;

/** The landing page's dock. */
export const landingApps = (onNavigate: (to: string) => void): DockApp[] =>
  ICONS.map((icon) => ({
    ...icon,
    sound: icon.id,
    body: <AppBody id={icon.id} onNavigate={onNavigate} />,
  }));
