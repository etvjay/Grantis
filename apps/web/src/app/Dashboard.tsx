import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { TestMoney } from "../components/TestMoney";
import { DropGroup } from "../landing/Drop";
import { play } from "../landing/sound";
import { Link } from "../routing/router";
import { saveCrossChainRecord } from "../state/crossChainStore";
import { resetDemoOrders, updateDemoOrderStatus } from "../state/demoOrders";
import {
  formatStellarEscrowError,
  getConfiguredStudioStellarAddress,
  saveLocalEscrowRecord,
} from "../state/escrowStore";
import type { OrderRow } from "../state/orderList";
import { sendOverdueRefund } from "../wallets/courier";
import { approveEscrowOrder, crossChainSignedBy, declineEscrowOrder } from "../wallets/escrowClient";
import { ClaimName } from "./ClaimName";
import { OrderCard, type Decision } from "./OrderCard";
import { shortAddress } from "./WalletMenu";
import { headline, isWaiting, rowStatus, type Side } from "./orderText";
import { useMyName } from "./useMyName";
import { useOrders, useSampleOrders, type OrdersState } from "./useOrders";
import type { Wallets } from "./useWallets";

type Go = { onNavigate: (to: string) => void };

/** Where buyers pay this wallet: its name if it has one, its address if not. */
export function checkoutPath(studio: string | null, name: string | null = null): string {
  const official = getConfiguredStudioStellarAddress().address;
  if (!studio || studio === official) return "/@studio";
  return name ? `/@${name}` : `/@studio?studio=${studio}`;
}

export function useCopy(text: string) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // The browser said no. Nothing was copied, so nothing says it was.
    }
  };
  return { copied, copy };
}

function CopyLink({ path, gold }: { path: string; gold?: boolean }) {
  const { copied, copy } = useCopy(`${window.location.origin}${path}`);
  return (
    <button type="button" className={`lg-btn${gold ? " lg-btn-gold" : ""} ap-with-icon`} onClick={() => void copy()}>
      {copied ? <CheckIcon size={15} aria-hidden="true" /> : <CopyIcon size={15} aria-hidden="true" />}
      {copied ? "Copied" : "Copy checkout link"}
    </button>
  );
}

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function Rows({
  title,
  orders,
  side,
  now,
  mine,
  selected,
  onSelect,
}: {
  title: string;
  orders: OrderRow[];
  side: Side;
  now: number;
  mine: string[];
  selected: string | undefined;
  onSelect: (id: string) => void;
}) {
  if (!orders.length) return null;
  return (
    <section>
      <h2>{title}</h2>
      <DropGroup>
        <ul>
          <AnimatePresence initial={false}>
            {orders.map((o) => {
              const status = rowStatus(o, side, now, mine);
              return (
                <motion.li key={o.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <button
                    type="button"
                    className="ap-row"
                    data-drop
                    aria-pressed={o.id === selected}
                    onClick={() => onSelect(o.id)}
                  >
                    {o.id === selected && (
                      <motion.i
                        layoutId="ap-selected"
                        aria-hidden="true"
                        transition={{ type: "spring", stiffness: 420, damping: 36 }}
                      />
                    )}
                    <span>
                      <strong>
                        {o.amount} USDC from {o.paidFrom.replace(" Sepolia", "").replace(" Fuji", "")}
                      </strong>
                      <small>{side === "studio" ? shortAddress(o.buyer) : `To ${shortAddress(o.studio)}`}</small>
                    </span>
                    <em data-tone={status.tone}>{status.text}</em>
                  </button>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </DropGroup>
    </section>
  );
}

/** The part both real and sample orders share: a headline, a list, and the card for one order. */
function Board({
  side,
  orders,
  sample,
  actions,
  aside,
  note,
  footer,
  mine = [],
  silent = false,
  busy,
  problem,
  onDecide,
  onNavigate,
}: Go & {
  side: Side;
  orders: OrderRow[];
  sample: boolean;
  actions?: ReactNode;
  aside?: ReactNode;
  /** Replaces the usual line under the headline. */
  note?: string;
  footer?: ReactNode;
  /** The visitor's own wallets, to tell their passes from ones they gave. */
  mine?: string[];
  silent?: boolean;
  busy: { id: string; text: string } | null;
  problem: { id: string; text: string } | null;
  onDecide: (order: OrderRow, decision: Decision) => void;
}) {
  const now = useNow();
  const card = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const open = orders.filter((o) => o.status === "held").sort((a, b) => a.deadline - b.deadline);
  const closed = orders.filter((o) => o.status !== "held");
  // Open on whatever the headline is about: a pass that works, or the order with the least time left.
  const selected =
    orders.find((o) => o.id === picked) ??
    (side === "buyer" ? closed.find((o) => o.pass?.active) : undefined) ??
    open.find((o) => isWaiting(o, now)) ??
    open[0] ??
    closed[0];
  const head = headline(side, orders, now, mine);

  const select = (id: string) => {
    setPicked(id);
    // On a phone the card sits above the list, so bring it back into view.
    if (window.matchMedia("(max-width: 860px)").matches) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const top = (card.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 92;
      window.scrollTo({ top, behavior: still ? "auto" : "smooth" });
    }
  };

  return (
    <main className="ap-board">
      <header className="ap-head">
        <div>
          <h1>{head.title}</h1>
          <p>{note ?? head.note}</p>
        </div>
        {actions && <div className="lg-row ap-cols-head">{actions}</div>}
      </header>
      {aside}
      {selected && (
        <div className="ap-cols">
          <div className="ap-list">
            <Rows title={side === "studio" ? "Waiting for you" : "Waiting for the studio"} orders={open} side={side} now={now} mine={mine} selected={selected.id} onSelect={select} />
            <Rows title={side === "studio" ? "Answered" : "Before"} orders={closed} side={side} now={now} mine={mine} selected={selected.id} onSelect={select} />
            {footer && <div className="ap-list-foot">{footer}</div>}
          </div>
          <div ref={card} className="ap-card-wrap">
            <OrderCard
              key={selected.id}
              order={selected}
              side={side}
              now={now}
              mine={mine}
              silent={silent}
              sample={sample}
              busy={busy?.id === selected.id ? busy.text : busy ? "Another order is waiting for your wallet." : null}
              problem={problem?.id === selected.id ? problem.text : null}
              onDecide={(decision) => {
                setPicked(selected.id); // Stay on this order to see how it ends.
                onDecide(selected, decision);
              }}
              onNavigate={onNavigate}
            />
          </div>
        </div>
      )}
    </main>
  );
}

function Freshness({ list }: { list: OrdersState }) {
  const [busy, setBusy] = useState(false);
  const time = list.readAt && new Date(list.readAt * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return (
    <p>
      {list.incomplete ? "Some orders couldn’t be read, so one may be missing or out of date. " : null}
      {time && `Checked at ${time}. `}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void list.refresh().finally(() => setBusy(false));
        }}
      >
        {busy ? "Checking…" : "Check again"}
      </button>
    </p>
  );
}

/** While there is nothing to list: still looking, couldn't look, or nothing there. */
function Quiet({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <main className="ap-board">
      <header className="ap-head">
        <div>
          <h1>{title}</h1>
          <p>{body}</p>
        </div>
      </header>
      {children && <div className="ap-quiet">{children}</div>}
    </main>
  );
}

export function StudioOrders({ wallets, onNavigate }: Go & { wallets: Wallets }) {
  const studio = wallets.stellar?.address ?? null;
  const list = useOrders("studio", { stellar: studio, evm: null });
  const { name, claim } = useMyName(studio);
  const silent = wallets.stellar?.kind === "test";
  const path = checkoutPath(studio, name);
  const [busy, setBusy] = useState<{ id: string; text: string } | null>(null);
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);

  if (!studio) {
    return (
      <Quiet
        title="Sell places from a Stellar wallet"
        body="Buyers can pay from any chain, but every payment waits on Stellar. So that’s where you answer."
      >
        <div className="lg-row">
          <button type="button" className="lg-btn lg-btn-gold" onClick={() => void wallets.connectStellar()}>
            Connect a Stellar wallet
          </button>
          <Link to="/app/passes" onNavigate={onNavigate} className="lg-btn">
            See my passes
          </Link>
        </div>
      </Quiet>
    );
  }

  async function decide(order: OrderRow, decision: Decision) {
    setProblem(null);
    if (decision !== "send-back" && wallets.stellar && !wallets.stellar.isTestnet) {
      setProblem({ id: order.id, text: "Your Stellar wallet isn’t on Testnet. Switch it, then try again." });
      return;
    }
    setBusy({ id: order.id, text: decision === "send-back" ? "Sending the refund…" : silent ? "Sending it to Stellar…" : "Check your wallet to confirm…" });
    try {
      if (decision === "send-back") {
        const { txHash } = await sendOverdueRefund(order.kind, order.orderKey);
        if (order.kind === "crosschain") saveCrossChainRecord({ orderKey: order.orderKey, refundTx: txHash });
      } else if (order.kind === "crosschain") {
        const { txHash } = await crossChainSignedBy(studio as string)[decision](order.orderKey);
        if (decision === "decline") saveCrossChainRecord({ orderKey: order.orderKey, refundTx: txHash });
      } else {
        const act = decision === "approve" ? approveEscrowOrder : declineEscrowOrder;
        saveLocalEscrowRecord({
          orderKeyHex: order.orderKey,
          resolveTxHash: await act(order.orderKey, studio as string),
        });
      }
      play(decision === "approve" ? "approve" : "decline");
      list.settle(order.id, decision === "approve" ? "approved" : "refunded");
      void list.refresh();
    } catch (error) {
      setProblem({ id: order.id, text: formatStellarEscrowError(error, "action") });
    } finally {
      setBusy(null);
    }
  }

  const ready = wallets.stellar?.isTestnet ? <TestMoney key={studio} address={studio} needs="to-receive" /> : null;

  if (list.phase === "loading") return <Quiet title="Looking for your orders" body="Reading them from Stellar." />;
  if (list.phase === "failed") {
    return (
      <Quiet title="Can’t check right now" body="Stellar didn’t answer, so we won’t guess. Your orders are safe where they are.">
        <button type="button" className="lg-btn lg-btn-gold" onClick={() => void list.refresh()}>
          Try again
        </button>
      </Quiet>
    );
  }
  if (!list.orders.length) {
    return (
      <Quiet title="No orders yet" body="Share your checkout link. When someone pays, their order waits here for your answer.">
        {ready}
        <div className="lg-row">
          <CopyLink path={path} gold />
          {silent ? (
            // One person with a phone can play both parts.
            <button
              type="button"
              className="lg-btn"
              onClick={() => {
                wallets.switchTestWallet();
                onNavigate(path);
              }}
            >
              Pay it as a test buyer
            </button>
          ) : (
            <Link to={path} onNavigate={onNavigate} className="lg-btn">
              Open your checkout
            </Link>
          )}
        </div>
        {name ? (
          <p>
            You’re <strong>@{name}</strong>. Your checkout is {window.location.host}/@{name}.
          </p>
        ) : (
          <ClaimName onClaim={claim} />
        )}
        {!silent && (
          <p>
            Only trying it? Any test wallet can be a studio, including this one. Pay it from a second
            wallet to see both sides. <Link to="/docs/try-it" onNavigate={onNavigate}>Here’s how</Link>.
          </p>
        )}
        <Freshness list={list} />
      </Quiet>
    );
  }
  return (
    <Board
      side="studio"
      orders={list.orders}
      sample={false}
      actions={<CopyLink path={path} />}
      aside={ready}
      mine={[studio]}
      silent={silent}
      footer={
        <>
          <Freshness list={list} />
          {!name && <ClaimName onClaim={claim} />}
          <p>This list goes back about a day. Older orders keep working from their receipt link.</p>
        </>
      }
      busy={busy}
      problem={problem}
      onDecide={(order, decision) => void decide(order, decision)}
      onNavigate={onNavigate}
    />
  );
}

export function BuyerPasses({ wallets, onNavigate }: Go & { wallets: Wallets }) {
  const mine = [wallets.stellar?.address, wallets.evm?.toLowerCase()].filter((w): w is string => Boolean(w));
  const list = useOrders("buyer", { stellar: wallets.stellar?.address ?? null, evm: wallets.evm });
  const [busy, setBusy] = useState<{ id: string; text: string } | null>(null);
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);

  async function getBack(order: OrderRow) {
    setProblem(null);
    setBusy({ id: order.id, text: "Sending the refund…" });
    try {
      const { txHash } = await sendOverdueRefund(order.kind, order.orderKey);
      if (order.kind === "crosschain") saveCrossChainRecord({ orderKey: order.orderKey, refundTx: txHash });
      list.settle(order.id, "refunded");
      void list.refresh();
    } catch (error) {
      setProblem({ id: order.id, text: formatStellarEscrowError(error, "action") });
    } finally {
      setBusy(null);
    }
  }

  if (list.phase === "loading") return <Quiet title="Looking for your passes" body="Reading them from Stellar." />;
  if (list.phase === "failed") {
    return (
      <Quiet title="Can’t check right now" body="Stellar didn’t answer, so we won’t guess whether you have a pass.">
        <button type="button" className="lg-btn lg-btn-gold" onClick={() => void list.refresh()}>
          Try again
        </button>
      </Quiet>
    );
  }
  const older = (
    <p>
      This list goes back about a day, plus anything this browser remembers. For older ones,{" "}
      <Link to="/r" onNavigate={onNavigate}>open the receipt</Link>.
    </p>
  );
  if (!list.orders.length) {
    return (
      <Quiet title="No passes yet" body="Places you pay for with this wallet show up here.">
        <Link to="/@studio" onNavigate={onNavigate} className="lg-btn lg-btn-gold">
          Open the @studio checkout
        </Link>
        {older}
        <Freshness list={list} />
      </Quiet>
    );
  }
  return (
    <Board
      side="buyer"
      orders={list.orders}
      sample={false}
      mine={mine}
      footer={
        <>
          <Freshness list={list} />
          {older}
        </>
      }
      busy={busy}
      problem={problem}
      onDecide={(order) => void getBack(order)}
      onNavigate={onNavigate}
    />
  );
}

/** The same dashboard with made-up orders, for looking around without a wallet. */
export function SampleOrders({ side, connected, onNavigate }: Go & { side: Side; connected: boolean }) {
  const orders = useSampleOrders();
  return (
    <Board
      side={side}
      orders={orders}
      sample
      note="These are sample orders. Nothing here is real, so press anything."
      footer={
        <p className="ap-sample">
          <button type="button" data-quiet onClick={() => (play("reset"), resetDemoOrders())}>
            Start over
          </button>
          <Link to={side === "studio" ? "/app/sample/passes" : "/app/sample"} onNavigate={onNavigate}>
            {side === "studio" ? "See the buyer’s side" : "See the studio’s side"}
          </Link>
          <Link to="/app" onNavigate={onNavigate}>{connected ? "Back to your orders" : "Connect a wallet"}</Link>
        </p>
      }
      busy={null}
      problem={null}
      onDecide={(order, decision) => {
        play(decision === "approve" ? "approve" : "decline");
        updateDemoOrderStatus(order.id, decision === "approve" ? "active" : "declined");
      }}
      onNavigate={onNavigate}
    />
  );
}
