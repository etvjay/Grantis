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
import { getPrivyOnboardingConfig } from "./wallets/privyOnboarding";

interface OverviewLandingProps {
  onNavigate: (to: string) => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const STELLAR_SETTLEMENT_URL =
  "https://stellar.expert/explorer/testnet/tx/85c5b537aab1f2b4a01601e370d321f69925daed1cb9286b6ff7c7301902b37e";
const FUJI_SETTLEMENT_URL =
  "https://stellar.expert/explorer/testnet/tx/5a1db138607df20fd899a7f97b42a37421bac5a7dd6178a3f9696dde41113257";
const BASE_SETTLEMENT_URL =
  "https://stellar.expert/explorer/testnet/tx/7333aebb78aed6d7b7412e0f0997bf3734833dfece8d9bff72e4244729ea04b2";
const AXELAR_GRANT_URL =
  "https://stellar.expert/explorer/testnet/tx/207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00";
const PQC_TX_URL =
  "https://stellar.expert/explorer/testnet/tx/9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb";
const ZK_TX_URL =
  "https://stellar.expert/explorer/testnet/tx/f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4";
const SEAT_CANCEL_URL =
  "https://stellar.expert/explorer/testnet/tx/6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a";
const STELLAR_ROUTER_URL =
  "https://stellar.expert/explorer/testnet/contract/CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO";
const STELLAR_LOCAL_GRANT_URL =
  "https://stellar.expert/explorer/testnet/tx/5e6ad393801fb5e70fc5b49a14497b41e6b8f75a31b7fd6984f3748f6c2b17f9";
const FUJI_RECEIVER_URL =
  "https://testnet.snowtrace.io/address/0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5";
const BASE_RECEIVER_URL =
  "https://sepolia.basescan.org/address/0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc";
const SEPOLIA_RECEIVER_URL =
  "https://sepolia.etherscan.io/address/0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4";
const SOURCIFY_FUJI_V2_URL =
  "https://repo.sourcify.dev/43113/0x580347826406e936213645e79E71434EF7C0593e";
const NPM_SDK_URL = "https://www.npmjs.com/package/@grantis-stellar/sdk";
const GITHUB_REPO_URL = "https://github.com/etvjay/Grantis";
const VERIFY_CMD = "node scripts/verify-live.mjs";

const EVIDENCE_ROWS = [
  {
    type: "Happy",
    label: "Avalanche Fuji → Stellar settlement",
    result: "Exact 10.0000000 USDC settled via CctpForwarder (ledger 6425048)",
    url: FUJI_SETTLEMENT_URL,
  },
  {
    type: "Happy",
    label: "Ethereum Sepolia → Stellar settlement",
    result: "Exact 10.0000000 USDC settled; Iris V2 complete (ledger 6438199)",
    url: STELLAR_SETTLEMENT_URL,
  },
  {
    type: "Happy",
    label: "Base Sepolia → Stellar settlement",
    result: "Exact 10.0000000 USDC settled; Iris V2 complete (ledger 6446404)",
    url: BASE_SETTLEMENT_URL,
  },
  {
    type: "Happy",
    label: "Stellar-native 30-day pass grant",
    result: "GrantisMultiChainRouter granted @pilot (expires_at 1800996665); dup #5 reverted",
    url: STELLAR_LOCAL_GRANT_URL,
  },
  {
    type: "Happy",
    label: "Multi-chain pass receivers registered",
    result: "Avalanche Fuji (0x9Cae…16B5), Base Sepolia (0xaeeE…3BCc), Ethereum Sepolia (0x8A8b…02a4)",
    url: STELLAR_ROUTER_URL,
  },
  {
    type: "Happy",
    label: "Axelar GMP pass activation (Fuji)",
    result: "Fuji pass active=true, +30d per approval (expiresAt 1803439847)",
    url: AXELAR_GRANT_URL,
  },
  {
    type: "Happy",
    label: "Hybrid ML-DSA-65 + Ed25519 attestation",
    result: "Real FIPS 204 signature verified on Soroban Protocol 30",
    url: PQC_TX_URL,
  },
  {
    type: "Happy",
    label: "Circom 2.2.2 BN254 Groth16 ZK proof",
    result: "Real Poseidon Merkle + nullifier proof verified on Soroban",
    url: ZK_TX_URL,
  },
  {
    type: "Happy",
    label: "Sponsored seat conservation (cancel)",
    result: "2 student + 2 sponsor = 4 USDC → 2 refunded, 2 restored, contract 0",
    url: SEAT_CANCEL_URL,
  },
  {
    type: "Guard",
    label: "Fail-closed access API outage",
    result: "GET /v1/access/:wallet returns HTTP 503 access_unavailable (never false)",
    url: null,
  },
  {
    type: "Guard",
    label: "Duplicate grant, cap breach & squatting",
    result: "Reverted on-chain: dup #5, cap #11, dup nullifier #9, squat #2",
    url: null,
  },
  {
    type: "Guard",
    label: "ZK replay & tampered Merkle root",
    result: "Reverted on-chain: replay Error(Contract, #4), bad root Error(Contract, #3)",
    url: ZK_TX_URL,
  },
] as const;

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
    a: "It’s optional. Buyers can pay native test USDC from a Stellar wallet or from an EVM wallet on Base Sepolia, Avalanche Fuji, or Ethereum Sepolia. The studio receives it on Stellar Testnet, and GrantisMultiChainRouter issues the 30-day pass on the buyer’s chain: native on Stellar Testnet or via Axelar GMP to Avalanche Fuji, Base Sepolia, or Ethereum Sepolia.",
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
    a: "No. Sponsored Seats and Sponsored Cohorts are separate Stellar Testnet flows, not reversals of @studio checkout. On cancellation, 2 USDC returns to the student and 2 USDC restores to the sponsor budget on Stellar, leaving 0 in the contract.",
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
    q: "Can I integrate Grantis from my own app?",
    a: "Yes. Install @grantis-stellar/sdk from npm (npm install @grantis-stellar/sdk) and call the live Neon Function API directly. Full copy-paste examples for merchant, settlement, and user flows are in /docs/sdk.",
  },
  {
    q: "Can I verify the demo without API keys?",
    a: "Yes. Run `node scripts/verify-live.mjs` to re-check public RPCs and Horizon Testnet against the verified 29 passed, 0 failed. The live receipt at /r/ord_1f1363869171 also works with zero wallets or secrets.",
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
                  Try /@studio checkout
                </button>
              </PillBloom>
              <motion.button
                type="button"
                className="gr-btn-ghost"
                style={{ padding: "12px 20px", fontSize: 14 }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.48, delay: 0.54, ease: EASE_OUT }}
                onClick={() => onNavigate("/r/ord_1f1363869171")}
              >
                Inspect live receipt
              </motion.button>
              <motion.button
                type="button"
                className="gr-btn-ghost"
                style={{ padding: "12px 20px", fontSize: 14 }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.48, delay: 0.58, ease: EASE_OUT }}
                onClick={() => onNavigate("/docs/sdk")}
              >
                SDK &amp; API Docs
              </motion.button>
            </div>

            <motion.p
              className="gr-hero-micro"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.62, ease: EASE_OUT }}
            >
              Test tokens only. Pay from a Stellar or EVM wallet.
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
                    Open <strong>/@studio</strong> and pay <strong>10 USDC</strong> from a Stellar
                    wallet or from Base Sepolia, Avalanche Fuji, or Ethereum Sepolia. Exact USDC
                    lands on Stellar Testnet and the receipt reads{" "}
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
                    <span className="gr-mono">GrantisMultiChainRouter</span> → Stellar-native pass
                    or Axelar GMP →{" "}
                    <span className="gr-mono">PaidGrantedPass</span> on Fuji, Base Sepolia, or
                    Ethereum Sepolia. Outage reads return{" "}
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
                <h3>Splits &amp; Payout Caps</h3>
                <ul>
                  <li><strong>Instructor split:</strong> 3 USDC instructor + 7 USDC studio on Stellar before +30d Fuji pass.</li>
                  <li><strong>Spending caps:</strong> 3 USDC/order and atomic 6 USDC/day cap enforced on-chain + Neon Postgres.</li>
                  <li>Duplicate fulfillments, wrong amounts, and cap breaches revert on-chain.</li>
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
                <h3>Sponsored Seats &amp; Cohorts</h3>
                <ul>
                  <li><strong>Per-order split:</strong> 2 student + 2 sponsor = 4 USDC held with single-use nullifier.</li>
                  <li><strong>Exact refund:</strong> On cancel, 2 returns to student, 2 restores to sponsor, contract 0.</li>
                  <li>Stellar Testnet only — not bridged back to Fuji.</li>
                </ul>
                <button type="button" className="gr-inline-link" onClick={() => onNavigate("/app/studio/ticket")}>
                  Inspect Split Ticket <ArrowRightIcon size={13} aria-hidden="true" />
                </button>
              </div>

              <div className="gr-glass-panel gr-offer-card">
                <div className="gr-offer-card-head">
                  <AtIcon size={24} weight="duotone" color="var(--gr-copper-ink)" aria-hidden="true" />
                  <span className="gr-card-kicker">Identity, PQC &amp; ZK</span>
                </div>
                <h3>Handles &amp; Cryptographic Proofs</h3>
                <ul>
                  <li><span className="gr-mono">GrantisHandleRegistry</span> rejects squatting (<span className="gr-mono">#2</span>) with two-party transfer.</li>
                  <li>Hybrid <strong>Ed25519 + ML-DSA-65</strong> attestations verified on Soroban Protocol 30.</li>
                  <li>Real <strong>Circom 2.2.2 BN254 Groth16</strong> eligibility proofs verified live on-chain.</li>
                </ul>
                <button type="button" className="gr-inline-link" onClick={() => onNavigate("/docs/proofs")}>
                  View Proof Docs <ArrowRightIcon size={13} aria-hidden="true" />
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
                <p>Pay at <span className="gr-mono">/@studio</span> from a Stellar or EVM wallet and reopen <span className="gr-mono">/r/:orderId</span>.</p>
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
                <p>0 failed on 2026-12-27. Run <span className="gr-mono">{VERIFY_CMD}</span> with zero API keys.</p>
              </div>
              <div className="gr-verify-card">
                <div className="gr-card-kicker">Contract source</div>
                <div className="gr-verify-stat">exact_match</div>
                <p>PaidGrantedPass verified on Sourcify. Source match, not a security audit.</p>
              </div>
              <div className="gr-verify-card">
                <div className="gr-card-kicker">Published SDK</div>
                <div className="gr-verify-stat gr-tabular">v0.1.0</div>
                <p>
                  <a href={NPM_SDK_URL} target="_blank" rel="noreferrer" className="gr-inline-link">
                    @grantis-stellar/sdk <ArrowUpRightIcon size={12} aria-hidden="true" />
                  </a>{" "}
                  live on npm with verified smoke test.
                </p>
              </div>
              <div className="gr-verify-card">
                <div className="gr-card-kicker">Automated suites</div>
                <div className="gr-verify-stat gr-tabular">29 · 11 · 13</div>
                <p>TS 29/29 (protocol 14, sdk 1, api 8, workers 6), Forge 11/11, Cargo 13/13.</p>
              </div>
            </div>

            <div className="gr-glass-panel" style={{ padding: 20, marginTop: 18 }}>
              <div className="gr-card-kicker" style={{ marginBottom: 12 }}>
                Verified Happy &amp; Failure Path Evidence
              </div>
              <div style={{ display: "grid", gap: 10 }}>
                {EVIDENCE_ROWS.map((row) => (
                  <div
                    key={row.label}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "68px minmax(0, 1fr) auto",
                      gap: 12,
                      alignItems: "center",
                      paddingBottom: 8,
                      borderBottom: "1px solid rgba(255,255,255,0.08)",
                      fontSize: 13,
                    }}
                  >
                    <span
                      className="gr-state"
                      data-state={row.type === "Happy" ? "settled" : "closed"}
                      style={{ justifyContent: "center", fontSize: 11, padding: "2px 8px" }}
                    >
                      {row.type}
                    </span>
                    <div style={{ color: "rgba(243,244,246,0.9)" }}>
                      <strong>{row.label}</strong>
                      <div style={{ color: "rgba(243,244,246,0.68)", fontSize: 12.5 }}>{row.result}</div>
                    </div>
                    {row.url ? (
                      <a
                        href={row.url}
                        target="_blank"
                        rel="noreferrer"
                        className="gr-inline-link"
                        style={{ whiteSpace: "nowrap" }}
                      >
                        Explorer <ArrowUpRightIcon size={12} aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="gr-mono" style={{ fontSize: 11, color: "rgba(243,244,246,0.55)" }}>
                        verified
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="gr-scope-grid">
              <div className="gr-glass-panel" style={{ padding: 20 }}>
                <span className="gr-state" data-state="settled" style={{ marginBottom: 10 }}>
                  Hybrid PQC live
                </span>
                <p style={{ margin: 0, fontSize: 13, color: "rgba(243,244,246,0.8)", lineHeight: 1.5 }}>
                  Ed25519 + FIPS 204 ML-DSA-65 verified both locally via{" "}
                  <span className="gr-mono">@grantis-stellar/sdk</span> and on-chain on Soroban Protocol 30.
                </p>
              </div>
              <div className="gr-glass-panel" style={{ padding: 20 }}>
                <span className="gr-state" data-state="waiting" style={{ marginBottom: 10 }}>
                  <GaugeIcon size={14} aria-hidden="true" />
                  Privy active
                </span>
                <p style={{ margin: 0, fontSize: 13, color: "rgba(243,244,246,0.8)", lineHeight: 1.5 }}>
                  Real <span className="gr-mono">@privy-io/react-auth</span> provider mounted with{" "}
                  <span className="gr-mono">VITE_PRIVY_APP_ID</span> ({privyConfig.statusLabel}).
                </p>
              </div>
              <div className="gr-glass-panel" style={{ padding: 20 }}>
                <span className="gr-state" data-state="settled" style={{ marginBottom: 10 }}>
                  Groth16 ZK live
                </span>
                <p style={{ margin: 0, fontSize: 13, color: "rgba(243,244,246,0.8)", lineHeight: 1.5 }}>
                  Real Circom 2.2.2 + snarkjs BN254 Poseidon Merkle proof verified live on{" "}
                  <span className="gr-mono">GrantisSponsoredSeatZk</span>. Replay and bad-root proofs revert.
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
                <h5>Source &amp; Pass Chains</h5>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">GitHub repo</a>
                <a href={STELLAR_ROUTER_URL} target="_blank" rel="noreferrer">Multi-chain router</a>
                <a href={FUJI_RECEIVER_URL} target="_blank" rel="noreferrer">Fuji receiver</a>
                <a href={BASE_RECEIVER_URL} target="_blank" rel="noreferrer">Base Sepolia receiver</a>
                <a href={SEPOLIA_RECEIVER_URL} target="_blank" rel="noreferrer">Sepolia receiver</a>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
