import { useState } from "react";
import { MotionConfig, motion } from "motion/react";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  AtIcon,
  CheckIcon,
  CopyIcon,
  GaugeIcon,
  GitForkIcon,
  HourglassIcon,
  ReceiptIcon,
  UsersFourIcon,
} from "@phosphor-icons/react";
import { MarketingHeader } from "./components/AppHeader";
import { BlurWords, PillBloom, ScrollBeam } from "./components/MotionPrimitives";
import { DualRailPlate } from "./components/DualRailPlate";
import { Link } from "./routing/router";
import { PQC_READINESS, getPrivyOnboardingConfig } from "./wallets/privyOnboarding";

interface OverviewLandingProps {
  onNavigate: (to: string) => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const STELLAR_SETTLEMENT_URL =
  "https://stellar.expert/explorer/testnet/tx/85c5b537aab1f2b4a01601e370d321f69925daed1cb9286b6ff7c7301902b37e";
const STELLAR_ROUTER_URL =
  "https://stellar.expert/explorer/testnet/contract/CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD";
const SOURCIFY_FUJI_V2_URL =
  "https://repo.sourcify.dev/43113/0x580347826406e936213645e79E71434EF7C0593e";
const GITHUB_REPO_URL = "https://github.com/etvjay/Grantis";
const VERIFY_CMD = "node scripts/verify-live.mjs";

const PROBLEMS = [
  {
    num: "01",
    title: "Is there a seat to give?",
    body: "If an unverified transfer opens the door automatically, the studio loses its chance to check capacity or eligibility, handle a refund, or split the payment with an instructor.",
  },
  {
    num: "02",
    title: "Did the money arrive, and can I get in?",
    body: "A single “success” message can mean either. Buyers need to see payment and access separately, especially while waiting for approval.",
  },
  {
    num: "03",
    title: "Whose money gets returned?",
    body: "A pooled balance shows a total, not who paid for this order. When a sponsored seat or cohort cancels, the studio needs to know which share belongs to the student and which returns to the sponsor budget.",
  },
  {
    num: "04",
    title: "Did the exact amount arrive?",
    body: "EVM networks record USDC to six decimal places; Stellar records it to seven. Rounding during conversion can quietly put the receipt and the ledger out of agreement.",
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "Why not just grant access as soon as someone pays?",
    a: "Receiving money and accepting a buyer are different decisions. A studio may need to check capacity, confirm eligibility, or settle an instructor split. The buyer sees that the money arrived without being promised a seat too early.",
  },
  {
    q: "Do buyers need a Stellar wallet?",
    a: "No. For @studio checkout, buyers pay native test USDC on Base Sepolia, Avalanche Fuji, or Ethereum Sepolia from an EVM wallet. The studio receives it on Stellar Testnet, and the approved pass lives on Avalanche Fuji.",
  },
  {
    q: "I see “Paid · awaiting approval.” Should I pay again?",
    a: "No. That status means the studio has received your payment. Reopen the same receipt URL (/r/:orderId) to check access. It changes to Access active only once Fuji confirms the pass.",
  },
  {
    q: "What happens if the connection to Fuji fails?",
    a: "Grantis cannot confirm the pass, so it refuses to grant entry from that read. The access API returns HTTP 503 access_unavailable — meaning “we can’t check right now,” not “you don’t have a pass.”",
  },
  {
    q: "Is a sponsored cohort cancellation bridged back to Fuji?",
    a: "No. Sponsored Seat (V6) and Sponsored Cohort (V7) are separate Stellar Testnet flows, not reversals of @studio checkout. On cancellation, 2 USDC returns to the student and 2 USDC restores to the sponsor budget on Stellar, leaving 0 in the contract.",
  },
  {
    q: "Why do the two amounts have different decimal places?",
    a: "They represent the same 10 USDC. EVM USDC uses six decimal places (10.000000); Stellar USDC uses seven (10.0000000). Grantis converts whole base units with integer math — zero rounding drift.",
  },
  {
    q: "Is Grantis audited or live on mainnet?",
    a: "No mainnet deployment or security audit is claimed. This is a testnet-only prototype built for Stellar Hacks: Full Orbit. The Sourcify source match and test suites are verifiable evidence, not substitutes for an audit.",
  },
  {
    q: "Can I verify the demo without API keys?",
    a: "Yes. Run `node scripts/verify-live.mjs` to re-check public RPCs and Horizon Testnet against the reported 29 passed, 0 failed. The static preview also works with zero wallets or secrets.",
  },
] as const;

export function OverviewLanding({ onNavigate }: OverviewLandingProps) {
  const [copiedVerify, setCopiedVerify] = useState(false);
  const privyConfig = getPrivyOnboardingConfig();

  function jumpTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function copyVerify() {
    try {
      await navigator.clipboard.writeText(VERIFY_CMD);
      setCopiedVerify(true);
      window.setTimeout(() => setCopiedVerify(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="gr-root">
        <MarketingHeader onNavigate={onNavigate} onJump={jumpTo} />

        {/* 01 · CENTERED SLATE-MIST HERO + DOCKED EXAMPLE RECEIPT */}
        <section className="gr-hero">
          <div className="gr-hero-art-bg" aria-hidden="true">
            <DualRailPlate />
          </div>

          <div className="gr-hero-center">
            <motion.span
              className="gr-eyebrow"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
            >
              <span className="gr-eyebrow-dot" />
              Grantis · Checkout for studio passes · Testnet only
            </motion.span>

            <BlurWords
              as="h1"
              className="gr-display gr-display-xl"
              lines={["Paid is not", "granted."]}
              immediate
              delay={0.08}
            />

            <motion.p
              className="gr-subhead gr-hero-sub"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.34, ease: EASE_OUT }}
            >
              A payment tells you money moved. It doesn&rsquo;t tell you there&rsquo;s a seat. With
              one <strong>/@studio</strong> link, buyers pay in test USDC, studios confirm exactly
              what arrived, and a 30-day pass starts only after approval.
            </motion.p>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
              <PillBloom immediate delay={0.44}>
                <button
                  type="button"
                  className="gr-btn-light gr-btn-light-lg"
                  onClick={() => onNavigate("/@studio")}
                >
                  Open /@studio checkout
                </button>
              </PillBloom>
              <motion.button
                type="button"
                className="gr-btn-ghost"
                style={{ padding: "12px 20px", fontSize: 14 }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.48, delay: 0.54, ease: EASE_OUT }}
                onClick={() => onNavigate("/r/gr_pending_01")}
              >
                Inspect sample receipt
              </motion.button>
            </div>

            <motion.p
              className="gr-hero-micro"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.62, ease: EASE_OUT }}
            >
              Test tokens only. Buyers do not need a Stellar wallet.
            </motion.p>
          </div>

          <motion.div
            className="gr-hero-receipt-dock"
            initial={{ opacity: 0, y: 34 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.72, delay: 0.56, ease: EASE_OUT }}
          >
            <div className="gr-hero-receipt-top">
              <span className="gr-card-kicker">Example receipt · @studio · 10 USDC</span>
              <span className="gr-mono" style={{ fontSize: 11, color: "var(--gr-ink-muted)" }}>
                /r/gr_pending_01
              </span>
            </div>
            <div className="gr-hero-receipt-grid">
              <div className="gr-hero-receipt-cell">
                <div className="gr-card-kicker" style={{ marginBottom: 8 }}>Track 1 · Payment</div>
                <span className="gr-state" data-state="settled">
                  <ReceiptIcon size={16} weight="regular" aria-hidden="true" />
                  10 USDC received by @studio
                </span>
                <div className="gr-hero-receipt-meta">Settled on Stellar Testnet</div>
              </div>
              <div className="gr-hero-receipt-cell">
                <div className="gr-card-kicker" style={{ marginBottom: 8 }}>Track 2 · Access</div>
                <span className="gr-state" data-state="waiting">
                  <HourglassIcon size={16} weight="regular" aria-hidden="true" />
                  Paid · awaiting approval
                </span>
                <div className="gr-hero-receipt-meta">
                  After approval: <strong>Access active</strong> on Avalanche Fuji (+30d)
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        <div className="gr-hero-caption-strip">
          <div className="gr-container gr-jump-row">
            <button type="button" onClick={() => jumpTo("problem")}>The problem</button>
            <button type="button" onClick={() => jumpTo("solution")}>How it works</button>
            <button type="button" onClick={() => jumpTo("offers")}>What you get</button>
            <button type="button" onClick={() => jumpTo("audience")}>Who it&rsquo;s for</button>
            <button type="button" onClick={() => jumpTo("proof")}>Proof &amp; limits</button>
            <button type="button" onClick={() => jumpTo("faq")}>FAQ</button>
          </div>
        </div>

        {/* 02 · THE PROBLEM */}
        <section id="problem" className="gr-band gr-band-obsidian">
          <div className="gr-container">
            <div className="gr-section-head">
              <span className="gr-eyebrow gr-eyebrow-copper">
                <span className="gr-eyebrow-dot" />
                The Problem
              </span>
              <BlurWords
                className="gr-display gr-display-lg"
                lines={["Four things a transfer", "alone can’t tell you."]}
              />
              <p className="gr-subhead">
                In cross-chain commerce, payment settlement and access fulfillment are usually
                treated as one event. That breaks control for studios and clarity for buyers.
              </p>
            </div>

            <div className="gr-problem-grid">
              {PROBLEMS.map((p) => (
                <article key={p.num} className="gr-problem-card">
                  <span className="gr-problem-num gr-mono">{p.num}</span>
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 03 · THE SOLUTION — Luminous scroll beam */}
        <section id="solution" className="gr-band gr-band-obsidian" style={{ paddingTop: 28 }}>
          <div className="gr-container">
            <div className="gr-section-split-head">
              <div>
                <span className="gr-eyebrow" style={{ marginBottom: 16 }}>
                  <span className="gr-eyebrow-dot" />
                  The Solution
                </span>
                <BlurWords
                  className="gr-display gr-display-lg"
                  lines={["Follow one", "10 USDC payment."]}
                  align="left"
                />
              </div>
              <button
                type="button"
                className="gr-btn-light"
                onClick={() => onNavigate("/@studio")}
              >
                Open /@studio
              </button>
            </div>

            <div className="gr-beam-wrap">
              <ScrollBeam />
              <div className="gr-timeline-grid">
                <div className="gr-timeline-step">
                  <span className="gr-eyebrow">Track 1 · Settlement</span>
                  <h3>Did the studio receive the money?</h3>
                  <p>
                    Open <strong>/@studio</strong> and pay <strong>10 USDC</strong> from Base
                    Sepolia, Avalanche Fuji, or Ethereum Sepolia — no Stellar wallet needed. Exact
                    USDC lands on Stellar Testnet and the receipt reads{" "}
                    <strong>Paid · awaiting approval</strong>.
                  </p>
                  <div className="gr-step-meta-box">
                    <strong>Verify:</strong> Circle CCTP V2 (<span className="gr-mono">2000</span>)
                    + <span className="gr-mono">CctpForwarder</span> + muxed{" "}
                    <span className="gr-mono">M</span>-address.{" "}
                    <span className="gr-mono">10.000000</span> →{" "}
                    <span className="gr-mono">10.0000000</span> (0 drift).
                  </div>
                </div>

                <div className="gr-timeline-step">
                  <span className="gr-eyebrow gr-eyebrow-copper">Studio Decision</span>
                  <h3>Only the studio can say yes.</h3>
                  <p>
                    A settled payment leaves access off. Inside{" "}
                    <span className="gr-mono">/app/studio</span>, the merchant approves using{" "}
                    <strong>Varial (formerly Freighter)</strong> on Stellar Testnet or a WebAuthn
                    passkey.
                  </p>
                  <button
                    type="button"
                    className="gr-btn-ghost"
                    onClick={() => onNavigate("/app/studio")}
                  >
                    Open Studio Queue
                  </button>
                </div>

                <div className="gr-timeline-step">
                  <span className="gr-eyebrow">Track 2 · Permission</span>
                  <h3>Has the studio granted access?</h3>
                  <p>
                    Approval sends an instruction — not funds — to Avalanche Fuji. Once confirmed,
                    the same <span className="gr-mono">/r/:orderId</span> receipt reads{" "}
                    <strong>Access active</strong> for <strong>30 days</strong>.
                  </p>
                  <div className="gr-step-meta-box">
                    <strong>Verify:</strong> Soroban{" "}
                    <span className="gr-mono">PaidGrantedRouter</span> → Axelar GMP → Fuji{" "}
                    <span className="gr-mono">PaidGrantedPass</span> v2. Outage reads return{" "}
                    <span className="gr-mono">HTTP 503</span>.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 04 · EVERYTHING GRANTIS OFFERS (Olive wash) */}
        <section id="offers" className="gr-band gr-band-olive">
          <div className="gr-container">
            <div className="gr-section-head">
              <span className="gr-eyebrow">
                <span className="gr-eyebrow-dot" />
                Everything Grantis Offers
              </span>
              <BlurWords
                className="gr-display gr-display-lg"
                lines={["Built for payments, splits,", "policies, and cancellations."]}
              />
            </div>

            <div className="gr-offers-grid">
              <div className="gr-glass-panel gr-offer-card">
                <div className="gr-offer-card-head">
                  <ReceiptIcon size={24} weight="duotone" color="var(--gr-teal-ink)" aria-hidden="true" />
                  <span className="gr-card-kicker">Take a payment &amp; decide access</span>
                </div>
                <h3>Core @studio Checkout</h3>
                <ul>
                  <li>One shareable <span className="gr-mono">/@studio</span> link — no dashboard needed to pay.</li>
                  <li>Reopenable <span className="gr-mono">/r/:orderId</span> receipt separates payment from access.</li>
                  <li>Studio queue supports Varial (formerly Freighter) and WebAuthn passkeys.</li>
                  <li>Fail-closed access reads return HTTP 503 on outage, never false.</li>
                </ul>
                <button type="button" className="gr-inline-link" onClick={() => onNavigate("/@studio")}>
                  Open /@studio <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>

              <div className="gr-glass-panel gr-offer-card">
                <div className="gr-offer-card-head">
                  <GitForkIcon size={24} weight="duotone" color="var(--gr-copper-ink)" aria-hidden="true" />
                  <span className="gr-card-kicker">Collaborators &amp; policy</span>
                </div>
                <h3>Splits &amp; Payout Caps (V3–V4)</h3>
                <ul>
                  <li><strong>V3 @pilot split:</strong> 3 USDC instructor + 7 USDC studio on Stellar before +30d Fuji pass.</li>
                  <li><strong>V4 caps:</strong> 3 USDC/order and atomic 6 USDC/day cap enforced on-chain + Neon Postgres.</li>
                  <li>Duplicate fulfillments and cap breaches revert on-chain.</li>
                </ul>
                <button type="button" className="gr-inline-link" onClick={() => onNavigate("/app/studio")}>
                  Open Studio Queue <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>

              <div className="gr-glass-panel gr-offer-card">
                <div className="gr-offer-card-head">
                  <UsersFourIcon size={24} weight="duotone" color="var(--gr-teal-ink)" aria-hidden="true" />
                  <span className="gr-card-kicker">Separate · Stellar Testnet only</span>
                </div>
                <h3>Sponsored Seats &amp; Cohorts (V6–V7)</h3>
                <ul>
                  <li><strong>V6 Seat:</strong> 2 student + 2 sponsor = 4 USDC held per order.</li>
                  <li><strong>V7 Cohort:</strong> On cancel, 2 refunded to student, 2 restored to sponsor, contract 0.</li>
                  <li>Stellar Testnet only — not bridged back to Fuji.</li>
                </ul>
                <button type="button" className="gr-inline-link" onClick={() => onNavigate("/app/studio/ticket")}>
                  Inspect Split Ticket <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>

              <div className="gr-glass-panel gr-offer-card">
                <div className="gr-offer-card-head">
                  <AtIcon size={24} weight="duotone" color="var(--gr-copper-ink)" aria-hidden="true" />
                  <span className="gr-card-kicker">Ownership &amp; verification</span>
                </div>
                <h3>Handle Registry &amp; Zero-Key Proof</h3>
                <ul>
                  <li><span className="gr-mono">GrantisHandleRegistry</span> rejects squatting (<span className="gr-mono">#2</span>) with two-party transfer.</li>
                  <li>Default zero-secret SQLite demo or Neon Postgres migrations <span className="gr-mono">001</span>–<span className="gr-mono">008</span>.</li>
                  <li><span className="gr-mono">{VERIFY_CMD}</span> checks live state with no API keys (29/29 passed).</li>
                </ul>
                <button type="button" className="gr-inline-link" onClick={() => onNavigate("/app/studio/registry")}>
                  Open Handle Registry <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 05 · WHO IT'S FOR */}
        <section id="audience" className="gr-band gr-band-obsidian">
          <div className="gr-container">
            <div className="gr-section-head">
              <span className="gr-eyebrow">
                <span className="gr-eyebrow-dot" />
                Who It&rsquo;s For
              </span>
              <BlurWords
                className="gr-display gr-display-md"
                lines={["Built for every role", "on the same receipt."]}
              />
            </div>

            <div className="gr-audience-grid">
              <div className="gr-audience-card">
                <span className="gr-card-kicker">Buyers</span>
                <h4>&ldquo;I paid. Can I get in?&rdquo;</h4>
                <p>Pay at <span className="gr-mono">/@studio</span> and reopen <span className="gr-mono">/r/:orderId</span> with no Stellar wallet.</p>
                <button type="button" className="gr-inline-link" onClick={() => onNavigate("/app/tickets")}>
                  My tickets <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>
              <div className="gr-audience-card">
                <span className="gr-card-kicker">Studios</span>
                <h4>&ldquo;Can I control the last seat?&rdquo;</h4>
                <p>Approve orders before granting access and split instructor payouts cleanly.</p>
                <button type="button" className="gr-inline-link" onClick={() => onNavigate("/app/studio")}>
                  Studio Queue <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>
              <div className="gr-audience-card">
                <span className="gr-card-kicker">Sponsors</span>
                <h4>&ldquo;Who gets what on cancel?&rdquo;</h4>
                <p>Restore sponsor budget per order without unwinding a pool (Stellar-only).</p>
                <button type="button" className="gr-inline-link" onClick={() => onNavigate("/app/studio/ticket")}>
                  Split Ticket <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>
              <div className="gr-audience-card">
                <span className="gr-card-kicker">Judges</span>
                <h4>&ldquo;What can I verify directly?&rdquo;</h4>
                <p>Run the zero-key verifier and inspect separate settlement, approval, and source links.</p>
                <button type="button" className="gr-inline-link" onClick={() => jumpTo("proof")}>
                  Proof &amp; limits <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 06 · LIVE PROOF & SCOPE (Teal wash) */}
        <section id="proof" className="gr-band gr-band-teal">
          <div className="gr-container">
            <div className="gr-section-split-head">
              <div>
                <span className="gr-eyebrow" style={{ marginBottom: 16 }}>
                  <span className="gr-eyebrow-dot" />
                  Live Proof &amp; Scope
                </span>
                <BlurWords
                  className="gr-display gr-display-lg"
                  lines={["Check the receipt", "against the testnets."]}
                  align="left"
                />
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="gr-btn-light" onClick={copyVerify}>
                  {copiedVerify ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                  {copiedVerify ? "Copied command" : "Copy verify command"}
                </button>
                <a href={SOURCIFY_FUJI_V2_URL} target="_blank" rel="noreferrer" className="gr-btn-ghost">
                  Sourcify Fuji v2 <ArrowUpRightIcon size={13} aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="gr-verify-grid">
              <div className="gr-verify-card">
                <div className="gr-card-kicker">Live verifier</div>
                <div className="gr-verify-stat gr-tabular">29/29 passed</div>
                <p>0 failed in reported run. Run <span className="gr-mono">{VERIFY_CMD}</span> with zero API keys.</p>
              </div>
              <div className="gr-verify-card">
                <div className="gr-card-kicker">Contract source</div>
                <div className="gr-verify-stat">exact_match</div>
                <p>PaidGrantedPass v2 on Sourcify. Source match, not a security audit.</p>
              </div>
              <div className="gr-verify-card">
                <div className="gr-card-kicker">Testnet deployment</div>
                <div className="gr-verify-stat gr-tabular">9 contracts</div>
                <p>Deployed across Avalanche Fuji and Stellar Testnet (not mainnet).</p>
              </div>
              <div className="gr-verify-card">
                <div className="gr-card-kicker">Automated suites</div>
                <div className="gr-verify-stat gr-tabular">24 · 11 · 13</div>
                <p>TypeScript 24/24, Forge 11/11, Soroban Cargo 13/13.</p>
              </div>
            </div>

            <div className="gr-scope-grid">
              <div className="gr-glass-panel" style={{ padding: 20 }}>
                <span className="gr-state" data-state="settled" style={{ marginBottom: 10 }}>
                  Hybrid PQC enforced
                </span>
                <p style={{ margin: 0, fontSize: 13, color: "rgba(243,244,246,0.8)", lineHeight: 1.5 }}>
                  {PQC_READINESS.liveToday}
                </p>
              </div>
              <div className="gr-glass-panel" style={{ padding: 20 }}>
                <span className="gr-state" data-state="waiting" style={{ marginBottom: 10 }}>
                  <GaugeIcon size={14} aria-hidden="true" />
                  Privy ready
                </span>
                <p style={{ margin: 0, fontSize: 13, color: "rgba(243,244,246,0.8)", lineHeight: 1.5 }}>
                  Real <span className="gr-mono">@privy-io/react-auth</span> provider mounted when{" "}
                  <span className="gr-mono">VITE_PRIVY_APP_ID</span> is set ({privyConfig.statusLabel}).
                </p>
              </div>
              <div className="gr-glass-panel" style={{ padding: 20 }}>
                <span className="gr-state" data-state="closed" style={{ marginBottom: 10 }}>
                  ZK &amp; Protocol 30
                </span>
                <p style={{ margin: 0, fontSize: 13, color: "rgba(243,244,246,0.8)", lineHeight: 1.5 }}>
                  ZK Merkle + nullifier verifier is enforced off-chain today. {PQC_READINESS.stellarProtocol30}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 07 · FAQ (Copper wash) */}
        <section id="faq" className="gr-band gr-band-copper">
          <div className="gr-container" style={{ maxWidth: 820 }}>
            <div className="gr-section-head">
              <span className="gr-eyebrow gr-eyebrow-copper">
                <span className="gr-eyebrow-dot" />
                FAQ
              </span>
              <BlurWords
                className="gr-display gr-display-lg"
                lines={["Straight answers,", "no jargon."]}
              />
            </div>

            {FAQ_ITEMS.map((item, idx) => (
              <details key={item.q} className="gr-faq-details" open={idx === 0}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 08 · CLOSING CTA + TEAL-TO-COPPER AURORA FOOTER */}
        <footer className="gr-closing">
          <div className="gr-container">
            <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
              <span className="gr-eyebrow">
                <span className="gr-eyebrow-dot" />
                Stellar Hacks · Full Orbit
              </span>
              <BlurWords
                className="gr-display gr-display-lg"
                lines={["See where the 10 USDC landed.", "Then check who opened the door."]}
              />
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                <PillBloom delay={0.18}>
                  <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-light gr-btn-light-lg">
                    Open /@studio
                  </Link>
                </PillBloom>
                <Link to="/connect" onNavigate={onNavigate} className="gr-btn-ghost" style={{ padding: "12px 20px", fontSize: 14 }}>
                  Enter workspace
                </Link>
              </div>
            </div>

            <div className="gr-footer-grid">
              <div>
                <div className="gr-brand" style={{ marginBottom: 12 }}>Grantis</div>
                <p style={{ margin: 0, fontSize: 12.5, color: "rgba(243,244,246,0.68)", maxWidth: 280, lineHeight: 1.55 }}>
                  Testnet-only prototype for Stellar Hacks: Full Orbit. Use test tokens only. No
                  mainnet service or security audit is claimed.
                </p>
              </div>
              <div className="gr-footer-col">
                <h5>Surfaces</h5>
                <Link to="/@studio" onNavigate={onNavigate}>/@studio checkout</Link>
                <Link to="/r" onNavigate={onNavigate}>/r open receipt</Link>
                <Link to="/connect" onNavigate={onNavigate}>/connect buffer</Link>
                <Link to="/app/tickets" onNavigate={onNavigate}>/app/tickets</Link>
                <Link to="/app/studio" onNavigate={onNavigate}>/app/studio</Link>
              </div>
              <div className="gr-footer-col">
                <h5>Sections</h5>
                <button type="button" onClick={() => jumpTo("problem")}>The problem</button>
                <button type="button" onClick={() => jumpTo("solution")}>How it works</button>
                <button type="button" onClick={() => jumpTo("offers")}>What you get</button>
                <button type="button" onClick={() => jumpTo("proof")}>Proof &amp; limits</button>
                <button type="button" onClick={() => jumpTo("faq")}>FAQ</button>
              </div>
              <div className="gr-footer-col">
                <h5>Source</h5>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">GitHub repo</a>
                <a href={SOURCIFY_FUJI_V2_URL} target="_blank" rel="noreferrer">Sourcify Fuji v2</a>
                <a href={STELLAR_ROUTER_URL} target="_blank" rel="noreferrer">Stellar router</a>
                <a href={STELLAR_SETTLEMENT_URL} target="_blank" rel="noreferrer">Settlement tx</a>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
