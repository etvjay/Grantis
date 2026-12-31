import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import {
  ArrowUpRightIcon,
  ListIcon,
  PlusIcon,
  SpeakerHighIcon,
  SpeakerSlashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { BrandMark } from "./components/AppHeader";
import { Dock, type DockHandle } from "./landing/Dock";
import { DropGroup } from "./landing/Drop";
import { Gate, type Ending } from "./landing/Gate";
import { Glass } from "./landing/Glass";
import { Loader } from "./landing/Loader";
import { Segmented } from "./landing/Segmented";
import { Swap } from "./landing/Swap";
import {
  APPROVED_RECEIPT_PATH,
  APPROVED_TX_URL,
  CROSS_CHAIN_ESCROW_URL,
  DECLINED_RECEIPT_PATH,
  DECLINED_REFUND_URL,
  ENDINGS,
  ESCROW_ROUTER_URL,
  FAQ_ITEMS,
  GITHUB_REPO_URL,
  ORDERS,
  PLAIN_ESCROW,
  PROBLEMS,
  PROOF_ROWS,
  STATUS,
} from "./landing/content";
import { useFeel, useSoundOn } from "./landing/feel";
import { play, prepareSound, setSound } from "./landing/sound";
import { Link } from "./routing/router";
import "./landing/landing.css";

interface OverviewLandingProps {
  onNavigate: (to: string) => void;
}

const LOADED_KEY = "grantis:loaded";
const EASE = [0.22, 1, 0.36, 1] as const;

const SCENES = ["hero", "protocol", "walkthrough", "evidence", "roles", "faq", "footer"] as const;
type Scene = (typeof SCENES)[number];

const NAV = [
  { id: "endings", label: "How it works" },
  { id: "proof", label: "Proof" },
  { id: "who", label: "Who it’s for" },
] as const;

const scrollToY = (top: number) =>
  window.scrollTo({
    top,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });

const jumpTo = (id: string) => {
  const el = document.getElementById(id);
  if (el) scrollToY(el.getBoundingClientRect().top + window.scrollY);
};

/** The full loading animation plays once per visit. */
function alreadyLoaded(): boolean {
  try {
    return window.sessionStorage.getItem(LOADED_KEY) === "yes";
  } catch {
    return false;
  }
}

/** Rises into place once, when it scrolls into view. */
function Rise({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 34, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.8, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

function SoundButton() {
  const on = useSoundOn();
  return (
    <button
      type="button"
      className="lg-icon-btn"
      data-quiet
      aria-pressed={on}
      aria-label="Sound"
      title={on ? "Turn sound off" : "Turn sound on"}
      onClick={() => {
        setSound(!on);
        if (!on) window.setTimeout(() => play("soundOn"), 60);
      }}
    >
      {on ? (
        <SpeakerHighIcon size={17} aria-hidden="true" />
      ) : (
        <SpeakerSlashIcon size={17} aria-hidden="true" />
      )}
    </button>
  );
}

function Navbar({ onNavigate, onFollow }: OverviewLandingProps & { onFollow: () => void }) {
  const [menu, setMenu] = useState(false);
  const go = (to: string) => {
    setMenu(false);
    onNavigate(to);
  };

  return (
    <header className="lg-nav-wrap">
      <Glass radius={24} depth={16} bend={34} blur={5} className="lg-nav">
        <nav aria-label="Primary">
          <Link
            to="/"
            onNavigate={() => scrollToY(0)}
            className="lg-brand"
          >
            <BrandMark />
            Grantis
          </Link>
          <DropGroup className="lg-nav-links">
            {NAV.map((n) => (
              <button key={n.id} type="button" data-drop onClick={() => jumpTo(n.id)}>
                {n.label}
              </button>
            ))}
            <Link to="/docs" onNavigate={onNavigate} data-drop>
              Docs
            </Link>
          </DropGroup>
          <div className="lg-nav-end">
            <SoundButton />
            <button type="button" className="lg-btn lg-btn-gold lg-btn-sm" onClick={onFollow}>
              Follow a real order
            </button>
            <button
              type="button"
              className="lg-icon-btn lg-menu-btn"
              aria-expanded={menu}
              aria-controls="lg-menu"
              aria-label={menu ? "Close menu" : "Open menu"}
              onClick={() => setMenu((v) => !v)}
            >
              {menu ? <XIcon size={18} aria-hidden="true" /> : <ListIcon size={18} aria-hidden="true" />}
            </button>
          </div>
        </nav>
      </Glass>
      <AnimatePresence>
        {menu && (
          <motion.div
            id="lg-menu"
            className="lg-menu"
            initial={{ opacity: 0, scaleY: 0.4, scaleX: 0.82, y: -12 }}
            animate={{ opacity: 1, scaleY: 1, scaleX: 1, y: 0 }}
            exit={{ opacity: 0, scaleY: 0.6, scaleX: 0.9, y: -8 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
          >
            {NAV.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setMenu(false);
                  jumpTo(n.id);
                }}
              >
                {n.label}
              </button>
            ))}
            <Link to="/docs" onNavigate={go}>
              Docs
            </Link>
            <hr />
            <Link to="/app/tickets" onNavigate={go}>
              My tickets
            </Link>
            <Link to="/r" onNavigate={go}>
              Find my receipt
            </Link>
            <Link to="/connect" onNavigate={go}>
              Sign in
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

const HERO_ROWS: Record<"held" | "approved" | "declined", { money: string; access: string }> = {
  held: { money: "Held in escrow", access: "Locked until the studio decides" },
  approved: { money: "Paid to the studio", access: "30-day pass active" },
  declined: { money: "Back with the buyer", access: "No pass issued" },
};

function HeroReceipt({ onNavigate }: OverviewLandingProps) {
  const [ending, setEnding] = useState<"held" | "approved" | "declined">("held");
  const rows = HERO_ROWS[ending];

  return (
    <Glass radius={28} depth={28} bend={64} blur={6} className="lg-receipt">
      <div className="lg-receipt-head">
        <span>@studio</span>
        <span>10 USDC</span>
      </div>
      <Gate ending={ending} />
      <dl className="lg-receipt-rows" aria-live="polite">
        <div>
          <dt>Payment</dt>
          <dd>
            <Swap>{rows.money}</Swap>
          </dd>
        </div>
        <div>
          <dt>Access</dt>
          <dd data-granted={ending === "approved" || undefined}>
            <Swap>{rows.access}</Swap>
          </dd>
        </div>
      </dl>
      {ending === "held" ? (
        <div className="lg-row">
          <button
            type="button"
            className="lg-btn lg-btn-gold"
            data-quiet
            onClick={() => {
              play("approve");
              setEnding("approved");
            }}
          >
            Approve
          </button>
          <button
            type="button"
            className="lg-btn"
            data-quiet
            onClick={() => {
              play("decline");
              setEnding("declined");
            }}
          >
            Decline
          </button>
        </div>
      ) : (
        <div className="lg-row">
          <Link
            to={ending === "approved" ? APPROVED_RECEIPT_PATH : DECLINED_RECEIPT_PATH}
            onNavigate={onNavigate}
            className="lg-btn lg-btn-gold"
          >
            Open the real receipt
          </Link>
          <button
            type="button"
            className="lg-btn"
            data-quiet
            onClick={() => {
              play("reset");
              setEnding("held");
            }}
          >
            Start over
          </button>
        </div>
      )}
      <p className="lg-receipt-note">
        {ending === "held" ? (
          "You’re the studio. Each choice replays a real testnet order."
        ) : (
          <a
            className="lg-link"
            href={ending === "approved" ? APPROVED_TX_URL : DECLINED_REFUND_URL}
            target="_blank"
            rel="noreferrer"
          >
            See the transaction this replays
            <ArrowUpRightIcon size={13} aria-hidden="true" />
          </a>
        )}
      </p>
    </Glass>
  );
}

function Endings() {
  const ref = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (v) =>
    setIndex(Math.min(ENDINGS.length - 1, Math.max(0, Math.floor(v * ENDINGS.length)))),
  );
  const ending = ENDINGS[index];

  const pick = (id: (typeof ENDINGS)[number]["id"]) => {
    const el = ref.current;
    if (!el) return;
    const i = ENDINGS.findIndex((e) => e.id === id);
    const travel = el.offsetHeight - window.innerHeight;
    const top = el.getBoundingClientRect().top + window.scrollY;
    scrollToY(top + travel * ((i + 0.5) / ENDINGS.length));
  };

  return (
    <section id="endings" ref={ref} className="lg-endings" data-scene="walkthrough">
      <div className="lg-endings-pin">
        <div className="lg-shell">
          <h2 className="lg-title lg-center">One order, three endings.</h2>
          <Glass radius={30} depth={28} bend={60} blur={6} className="lg-order">
            <Segmented
              label="How the order ends"
              options={ENDINGS.map((e) => ({ id: e.id, label: e.tab }))}
              value={ending.id}
              onChange={pick}
            />
            <Gate ending={ending.id as Ending} />
            <div className="lg-order-copy">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={ending.id}
                  initial={{ opacity: 0, y: 22, filter: "blur(8px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -22, filter: "blur(8px)" }}
                  transition={{ duration: 0.45, ease: EASE }}
                >
                  <h3>{ending.body}</h3>
                  <dl>
                    <div>
                      <dt>Payment</dt>
                      <dd>{ending.money}</dd>
                    </div>
                    <div>
                      <dt>Access</dt>
                      <dd>{ending.access}</dd>
                    </div>
                  </dl>
                </motion.div>
              </AnimatePresence>
            </div>
          </Glass>
        </div>
      </div>
    </section>
  );
}

function Question({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg-question" data-drop>
      <h3>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {q}
          <motion.span
            aria-hidden="true"
            animate={{ rotate: open ? 135 : 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 18 }}
          >
            <PlusIcon size={16} />
          </motion.span>
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.36, ease: EASE }}
            style={{ overflow: "hidden" }}
          >
            <p>{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The hall photos sit still behind the page and dissolve into each other as sections arrive. */
function Stage({ scene }: { scene: Scene }) {
  const [warm, setWarm] = useState(false);
  const { scrollYProgress } = useScroll();
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "-5%"]);
  useEffect(() => {
    const t = window.setTimeout(() => setWarm(true), 1200);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="lg-stage" aria-hidden="true">
      <motion.div className="lg-stage-move" style={{ y }}>
        {SCENES.map((s) =>
          s === "hero" || s === scene || warm ? (
            <img
              key={s}
              src={`/scene-${s}.webp`}
              alt=""
              decoding="async"
              data-scene-name={s}
              data-on={s === scene || undefined}
            />
          ) : null,
        )}
      </motion.div>
      <div className="lg-stage-shade" data-hero={scene === "hero" || undefined} />
      <div className="lg-stage-glow" />
    </div>
  );
}

export function OverviewLanding({ onNavigate }: OverviewLandingProps) {
  const root = useRef<HTMLDivElement>(null);
  const dock = useRef<DockHandle>(null);
  const still = Boolean(useReducedMotion());
  const [loading, setLoading] = useState(() => !alreadyLoaded());
  const [entered, setEntered] = useState(() => alreadyLoaded());
  const page = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene>("hero");

  useFeel(root, still);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) setScene((e.target as HTMLElement).dataset.scene as Scene);
        }),
      { rootMargin: "-48% 0px -48% 0px" },
    );
    root.current?.querySelectorAll("[data-scene]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const t = window.setTimeout(prepareSound, 700);
    return () => window.clearTimeout(t);
  }, []);

  // Set directly: re-rendering the whole page as a window opens would make the genie stutter.
  const holdPage = useCallback((open: boolean) => {
    if (page.current) page.current.inert = open;
  }, []);

  const loaded = useCallback(() => {
    setLoading(false);
    try {
      window.sessionStorage.setItem(LOADED_KEY, "yes");
    } catch {
      // Without storage the animation simply plays again next time.
    }
  }, []);

  const follow = () => dock.current?.open("follow");

  const enter = (delay: number) => ({
    initial: false as const,
    animate: entered
      ? { opacity: 1, y: 0, filter: "blur(0px)" }
      : { opacity: 0, y: 40, filter: "blur(12px)" },
    transition: { duration: entered ? 1 : 0, delay: entered ? delay : 0, ease: EASE },
  });

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={root}
        className="gr-root lg-root"
        data-loading={loading || undefined}
        data-entered={entered || undefined}
        data-at={scene}
      >
        <Stage scene={scene} />

        <div ref={page} inert={loading}>
          <Navbar onNavigate={onNavigate} onFollow={follow} />

          <main>
            <section className="lg-hero" data-scene="hero">
              <div className="lg-shell lg-hero-grid">
                <div className="lg-hero-copy">
                  <motion.p className="lg-status" {...enter(0.1)}>
                    Paid is not granted.
                  </motion.p>
                  <h1 className="lg-headline">
                    {["Hold the payment.", "Choose who gets in."].map((line, i) => (
                      <motion.span key={line} {...enter(0.18 + i * 0.12)}>
                        {line}
                      </motion.span>
                    ))}
                  </h1>
                  <motion.p className="lg-lead" {...enter(0.42)}>
                    Grantis is a checkout for workshops, cohorts and paid communities. The buyer’s
                    USDC waits in escrow on Stellar until the studio says yes. Approve, and the
                    studio is paid and a 30-day pass starts together. Decline, and the buyer gets it
                    all back.
                  </motion.p>
                  <motion.div className="lg-row" {...enter(0.52)}>
                    <button type="button" className="lg-btn lg-btn-gold lg-btn-lg" onClick={follow}>
                      Follow a real order
                    </button>
                    <Link to="/@studio" onNavigate={onNavigate} className="lg-btn lg-btn-lg">
                      Open the checkout
                    </Link>
                  </motion.div>
                  <motion.p className="lg-hero-note" {...enter(0.6)}>
                    Runs on test networks with test money.
                  </motion.p>
                </div>
                <motion.div
                  className="lg-hero-card"
                  initial={false}
                  animate={entered ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 70, scale: 0.92 }}
                  transition={
                    entered
                      ? { type: "spring", stiffness: 90, damping: 16, delay: 0.38 }
                      : { duration: 0 }
                  }
                >
                  <HeroReceipt onNavigate={onNavigate} />
                </motion.div>
              </div>
            </section>

            <section className="lg-section" data-scene="protocol">
              <div className="lg-shell">
                <Rise>
                  <h2 className="lg-title">Most checkouts treat “paid” as “you’re in.”</h2>
                </Rise>
                <DropGroup className="lg-problems">
                  {PROBLEMS.map((p, i) => (
                    <Rise key={p.title} delay={i * 0.08}>
                      <div className="lg-problem" data-drop>
                        <h3>{p.title}</h3>
                        <p>{p.body}</p>
                      </div>
                    </Rise>
                  ))}
                </DropGroup>
              </div>
            </section>

            <Endings />

            <section className="lg-section" data-scene="protocol">
              <div className="lg-shell">
                <Rise>
                  <h2 className="lg-title">Escrow moves the money. This also opens the door.</h2>
                  <p className="lg-sub">
                    A pass is a record that a wallet is allowed in until a date. Your site reads it
                    before letting anyone through. One approval pays the studio and writes that
                    record, so neither can happen without the other.
                  </p>
                </Rise>
                <Rise delay={0.08} className="lg-compare">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">
                          <span className="lg-sr">Question</span>
                        </th>
                        <th scope="col">Plain escrow</th>
                        <th scope="col">Grantis</th>
                      </tr>
                    </thead>
                    <tbody>
                      {PLAIN_ESCROW.map((r) => (
                        <tr key={r.question}>
                          <th scope="row">{r.question}</th>
                          <td data-label="Plain escrow">{r.plain}</td>
                          <td data-label="Grantis">{r.grantis}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Rise>
              </div>
            </section>

            <section id="proof" className="lg-section" data-scene="evidence">
              <div className="lg-shell">
                <Rise className="lg-slab">
                  <div className="lg-slab-head">
                    <h2 className="lg-title">Check it yourself.</h2>
                    <p>Three real orders on public test networks. No wallet needed.</p>
                  </div>
                  <DropGroup className="lg-ledger">
                    {PROOF_ROWS.map((r) => (
                      <a
                        key={`${r.order}-${r.event}`}
                        href={r.href}
                        target="_blank"
                        rel="noreferrer"
                        data-drop
                      >
                        <span className="lg-ledger-order">{r.order}</span>
                        <strong>{r.event}</strong>
                        <span className="lg-ledger-detail">{r.detail}</span>
                        <span className="lg-ledger-link">
                          {r.link}
                          <ArrowUpRightIcon size={13} aria-hidden="true" />
                        </span>
                      </a>
                    ))}
                  </DropGroup>
                  <div className="lg-row lg-slab-foot">
                    <Link to={APPROVED_RECEIPT_PATH} onNavigate={onNavigate} className="lg-link">
                      Approved receipt
                    </Link>
                    <Link to={DECLINED_RECEIPT_PATH} onNavigate={onNavigate} className="lg-link">
                      Declined receipt
                    </Link>
                    <Link to={ORDERS.crossChain.receipt} onNavigate={onNavigate} className="lg-link">
                      Paid from Base receipt
                    </Link>
                    <a className="lg-link" href={ESCROW_ROUTER_URL} target="_blank" rel="noreferrer">
                      Escrow contract
                    </a>
                    <Link to="/docs/addresses" onNavigate={onNavigate} className="lg-link">
                      All contracts
                    </Link>
                  </div>
                </Rise>
              </div>
            </section>

            <section id="who" className="lg-section" data-scene="roles">
              <div className="lg-shell">
                <Rise>
                  <h2 className="lg-title lg-center">Three people, one receipt.</h2>
                </Rise>
                <div className="lg-arches">
                  {[
                    {
                      to: "/app/studio",
                      name: "Studios and cohort hosts",
                      body: "Share one link and keep the final say on who joins.",
                      verb: "Open the queue",
                    },
                    {
                      to: "/@studio",
                      name: "Buyers",
                      body: "Get one receipt that answers two questions: where’s my money, and am I in?",
                      verb: "Try the checkout",
                    },
                    {
                      to: "/docs/quickstart",
                      name: "Developers",
                      body: "Run a whole order from one short script, then put it in your app.",
                      verb: "Start in two minutes",
                    },
                  ].map((r, i) => (
                    <Rise key={r.name} delay={i * 0.1}>
                      <Link to={r.to} onNavigate={onNavigate} className="lg-arch" data-rim>
                        <strong>{r.name}</strong>
                        <span>{r.body}</span>
                        <em>{r.verb}</em>
                      </Link>
                    </Rise>
                  ))}
                </div>
              </div>
            </section>

            <section className="lg-section" data-scene="faq">
              <div className="lg-shell lg-split">
                <Rise>
                  <h2 className="lg-title">What’s live and what isn’t.</h2>
                  <dl className="lg-live">
                    {STATUS.map((s) => (
                      <div key={s.state}>
                        <dt>{s.state}</dt>
                        <dd>{s.body}</dd>
                      </div>
                    ))}
                  </dl>
                </Rise>
                <Rise delay={0.1}>
                  <h2 className="lg-title lg-title-sm">Common questions.</h2>
                  <DropGroup className="lg-questions">
                    {FAQ_ITEMS.map((f) => (
                      <Question key={f.q} {...f} />
                    ))}
                  </DropGroup>
                </Rise>
              </div>
            </section>

            <section className="lg-section lg-close" data-scene="footer">
              <div className="lg-shell">
                <Rise>
                  <h2 className="lg-headline lg-center">
                    <span>The payment is one fact.</span> <span>The pass is another.</span>
                  </h2>
                  <div className="lg-row lg-row-center">
                    <button type="button" className="lg-btn lg-btn-gold lg-btn-lg" onClick={follow}>
                      Follow a real order
                    </button>
                    <Link to="/docs" onNavigate={onNavigate} className="lg-btn lg-btn-lg">
                      Read the docs
                    </Link>
                  </div>
                </Rise>
              </div>
            </section>
          </main>

          <footer className="lg-footer">
            <div className="lg-shell lg-footer-grid">
              <div className="lg-footer-lead">
                <span className="lg-brand">
                  <BrandMark />
                  Grantis
                </span>
                <p>
                  Built for Stellar Hacks: Full Orbit. A testnet prototype using test tokens only. No
                  mainnet service or security audit is claimed.
                </p>
                <button
                  type="button"
                  className="lg-link"
                  onClick={() => {
                    window.scrollTo({ top: 0 });
                    setEntered(false);
                    setLoading(true);
                  }}
                >
                  Play the intro again
                </button>
              </div>
              <div>
                <h3>Open app</h3>
                <Link to="/app/tickets" onNavigate={onNavigate}>
                  My tickets
                </Link>
                <Link to="/r" onNavigate={onNavigate}>
                  Find my receipt
                </Link>
                <Link to="/app/studio" onNavigate={onNavigate}>
                  Studio queue
                </Link>
                <Link to="/connect" onNavigate={onNavigate}>
                  Sign in
                </Link>
              </div>
              <div>
                <h3>Documentation</h3>
                <Link to="/docs" onNavigate={onNavigate}>
                  Start here
                </Link>
                <Link to="/docs/try-it" onNavigate={onNavigate}>
                  Try both sides
                </Link>
                <Link to="/docs/addresses" onNavigate={onNavigate}>
                  Contract addresses
                </Link>
                <Link to="/docs/experiments" onNavigate={onNavigate}>
                  Experiments
                </Link>
                <Link to="/docs/sdk" onNavigate={onNavigate}>
                  SDK
                </Link>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">
                  GitHub repo
                </a>
              </div>
              <div>
                <h3>Explorers</h3>
                <a href={ESCROW_ROUTER_URL} target="_blank" rel="noreferrer">
                  Escrow contract
                </a>
                <a href={CROSS_CHAIN_ESCROW_URL} target="_blank" rel="noreferrer">
                  Cross-chain escrow
                </a>
              </div>
            </div>
          </footer>
        </div>

        <Dock
          ref={dock}
          ready={entered}
          still={still}
          onNavigate={onNavigate}
          onOpenChange={holdPage}
        />

        {loading && (
          <Loader
            still={still}
            target={() => root.current?.querySelector<HTMLElement>(".lg-nav .lg-brand") ?? null}
            onLeave={() => setEntered(true)}
            onDone={loaded}
          />
        )}
      </div>
    </MotionConfig>
  );
}
