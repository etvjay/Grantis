import { useState } from "react";
import { MotionConfig } from "motion/react";
import { BrandMark, MarketingHeader } from "./components/AppHeader";
import { Link } from "./routing/router";

interface OverviewLandingProps {
  onNavigate: (to: string) => void;
}

const APPROVED_RECEIPT_PATH =
  "/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e";
const DECLINED_RECEIPT_PATH =
  "/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6";
const ESCROW_APPROVED_PAY_URL =
  "https://stellar.expert/explorer/testnet/tx/fa7a9fbe9b676d1bf9d349056997df344df2b7888981d01b4a53bffd7821b073";
const ESCROW_APPROVED_TX_URL =
  "https://stellar.expert/explorer/testnet/tx/8f37015e9ad8c8f2c6f0fe43a772b6900e3c6b22a9078e67e6f79aa53c97ff4a";
const ESCROW_DECLINED_PAY_URL =
  "https://stellar.expert/explorer/testnet/tx/9edb5a554589ebd2ebb47d4b14d0f180ea393a3e7354152a0b777a617e74881c";
const ESCROW_DECLINED_REFUND_URL =
  "https://stellar.expert/explorer/testnet/tx/2a6dcbee7b5314a14f3f2ef27ecfb68f16becdc4619176a77a49b1d140ed28cc";
const STELLAR_ROUTER_URL =
  "https://stellar.expert/explorer/testnet/contract/CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO";
const STELLAR_ESCROW_ROUTER_URL =
  "https://stellar.expert/explorer/testnet/contract/CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6";
const FUJI_RECEIVER_URL =
  "https://testnet.snowtrace.io/address/0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5";
const BASE_RECEIVER_URL =
  "https://sepolia.basescan.org/address/0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc";
const SEPOLIA_RECEIVER_URL =
  "https://sepolia.etherscan.io/address/0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4";
const GITHUB_REPO_URL = "https://github.com/etvjay/Grantis";

const STEPS = [
  {
    number: "1",
    title: "Buyer pays 10 USDC",
    body: "Pay from a Stellar wallet. Base, Avalanche and Ethereum are in beta.",
  },
  {
    number: "2",
    title: "Studio approves or declines",
    body: "Even after payment lands, the pass stays locked until the studio opens the approval queue and clicks approve.",
  },
  {
    number: "3",
    title: "One receipt shows both",
    body: "The buyer checks one shareable link. It clearly separates whether they paid and whether they are allowed in.",
  },
] as const;

const ACTIONS = [
  {
    role: "See a live receipt",
    desc: "Inspect an approved Stellar escrow order: paid, approved by the studio, and showing its active 30-day pass.",
    verb: "Open approved receipt",
    to: APPROVED_RECEIPT_PATH,
  },
  {
    role: "See a declined receipt",
    desc: "Inspect a declined Stellar escrow order: full 10 USDC refunded to the buyer and no pass granted.",
    verb: "Open declined receipt",
    to: DECLINED_RECEIPT_PATH,
  },
  {
    role: "Try the checkout",
    desc: "Connect a real testnet wallet to pay 10 USDC to @studio. No simulated checkout buttons.",
    verb: "Open checkout",
    to: "/@studio",
  },
  {
    role: "Manage studio orders",
    desc: "Open the studio queue to review escrowed orders, approve access, or decline and refund.",
    verb: "Open queue",
    to: "/app/studio",
  },
  {
    role: "Read developer docs",
    desc: "Contracts, API routes, verification proofs, and the @grantis-stellar/sdk package.",
    verb: "Read docs",
    to: "/docs",
  },
] as const;

const PROOF_ROWS = [
  {
    label: "Approved order — payment",
    detail: "10 USDC locked in Stellar escrow while waiting for studio approval.",
    linkLabel: "View payment tx",
    href: ESCROW_APPROVED_PAY_URL,
  },
  {
    label: "Approved order — approval",
    detail: "Studio approved: 10 USDC paid to studio and 30-day Stellar pass started.",
    linkLabel: "View approval tx",
    href: ESCROW_APPROVED_TX_URL,
  },
  {
    label: "Declined order — payment",
    detail: "10 USDC locked in Stellar escrow for a second test order.",
    linkLabel: "View payment tx",
    href: ESCROW_DECLINED_PAY_URL,
  },
  {
    label: "Declined order — refund",
    detail: "Studio declined: full 10 USDC refunded to buyer and no pass granted.",
    linkLabel: "View refund tx",
    href: ESCROW_DECLINED_REFUND_URL,
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "Why does paying not give instant access?",
    a: "Your payment is held in escrow until the studio says yes. If they approve, your pass starts. If they decline, you get your money back. For now, this applies to Stellar payments only.",
  },
  {
    q: "What if the studio declines an order?",
    a: "For Stellar payments, the escrow contract returns the full 10 USDC to the buyer. Refunds for other chains are not automatic yet.",
  },
  {
    q: "Can a buyer check status without connecting a wallet?",
    a: "Yes. Every order has a public receipt link (/r/:orderId) showing payment status, approval status, QR code, and pass expiry date. The receipt link cannot grant access to gated content.",
  },
  {
    q: "Is this using real money?",
    a: "No. This is a testnet-only prototype for Stellar Hacks: Full Orbit using test USDC and test networks only. No mainnet service or security audit is claimed.",
  },
] as const;

export function OverviewLanding({ onNavigate }: OverviewLandingProps) {
  const [previewApproved, setPreviewApproved] = useState(false);

  const jumpTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="gr-root">
        <MarketingHeader onNavigate={onNavigate} onJump={jumpTo} />

        {/* 1 · HERO — clear in 5 seconds */}
        <section className="gr-hero-split">
          <figure className="gr-hero-media-col" aria-hidden="true">
            <img
              src="/scene-hero.webp"
              alt=""
              width={1672}
              height={941}
              decoding="async"
            />
          </figure>

          <div className="gr-hero-inner">
            <div className="gr-hero-copy-col">
              <span className="gr-eyebrow">Stellar Testnet prototype</span>

              <h1 className="gr-display gr-display-xl">
                Paid is not
                <br />
                granted.
              </h1>

              <p className="gr-lead">
                A buyer pays 10 USDC. The money is held in escrow and the pass stays locked until
                the studio approves. If they decline, the buyer gets it all back.
              </p>

              <div className="gr-hero-actions">
                <Link
                  to={APPROVED_RECEIPT_PATH}
                  onNavigate={onNavigate}
                  className="gr-btn-light gr-btn-light-lg"
                >
                  See a live receipt
                </Link>
                <Link to="/@studio" onNavigate={onNavigate} className="gr-text-link">
                  Try the checkout
                </Link>
              </div>
            </div>

            <div className="gr-hero-card-col">
              <div className="gr-receipt-sample" aria-label="Example receipt preview">
                <div className="gr-receipt-sample-head">
                  <span className="gr-mono">@studio · 10 USDC</span>
                  <button
                    type="button"
                    className="gr-text-link"
                    style={{ fontSize: 12 }}
                    onClick={() => setPreviewApproved((v) => !v)}
                  >
                    {previewApproved ? "Back to waiting" : "See it approved"}
                  </button>
                </div>

                <div className="gr-receipt-sample-row">
                  <div>
                    <span className="gr-state" data-state="settled">
                      Payment received
                    </span>
                  </div>
                  <span className="gr-receipt-sample-note">
                    {previewApproved ? "10 USDC paid to the studio" : "10 USDC held in escrow"}
                  </span>
                </div>

                <div className="gr-receipt-sample-row">
                  <div>
                    <span
                      className="gr-state"
                      data-state={previewApproved ? "active" : "waiting"}
                    >
                      {previewApproved
                        ? "Approved · 30-day pass active"
                        : "Waiting for studio approval"}
                    </span>
                  </div>
                  <span className="gr-receipt-sample-note">
                    {previewApproved ? "Buyer can now enter" : "No need to pay again"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2 · HOW IT WORKS — 3 plain steps */}
        <section id="solution" className="gr-band gr-band-a">
          <div className="gr-shell">
            <div style={{ maxWidth: 640, marginBottom: 40 }}>
              <span className="gr-eyebrow">How it works</span>
              <h2 className="gr-display gr-display-lg" style={{ marginTop: 12 }}>
                Three simple steps.
              </h2>
              <p className="gr-body" style={{ marginTop: 12 }}>
                One link to pay. One click for the studio to approve. One receipt both sides can
                check anytime.
              </p>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: 28,
                borderTop: "1px solid #39362e",
                paddingTop: 28,
              }}
            >
              {STEPS.map((step) => (
                <div key={step.number}>
                  <span className="gr-eyebrow">Step {step.number}</span>
                  <h3
                    className="gr-display"
                    style={{ fontSize: 22, margin: "8px 0 10px", color: "#f4efe6" }}
                  >
                    {step.title}
                  </h3>
                  <p className="gr-body" style={{ margin: 0, color: "#ada79c" }}>
                    {step.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3 · WHAT YOU CAN DO — 4 clear destinations */}
        <section id="audience" className="gr-band gr-band-b">
          <div className="gr-shell">
            <div style={{ maxWidth: 640, marginBottom: 24 }}>
              <span className="gr-eyebrow">Explore</span>
              <h2 className="gr-display gr-display-md" style={{ marginTop: 12 }}>
                What do you want to do?
              </h2>
            </div>

            <div className="gr-role-list">
              {ACTIONS.map((entry) => (
                <Link
                  key={entry.role}
                  to={entry.to}
                  onNavigate={onNavigate}
                  className="gr-role-row"
                >
                  <div className="gr-role-row-meta">
                    <div className="gr-role-row-title">
                      <strong>{entry.role}</strong>
                    </div>
                    <span className="gr-role-row-desc">{entry.desc}</span>
                  </div>
                  <span className="gr-role-row-verb">{entry.verb}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 4 · PROOF — compact 4-row table */}
        <section id="proof" className="gr-band gr-band-a">
          <div className="gr-shell">
            <div style={{ maxWidth: 640, marginBottom: 28 }}>
              <span className="gr-eyebrow">Proof</span>
              <h2 className="gr-display gr-display-md" style={{ marginTop: 12 }}>
                Real testnet transactions.
              </h2>
              <p className="gr-body" style={{ marginTop: 12 }}>
                Every link below opens a live block explorer. For the full contract list, post-quantum
                receipt checks, and sponsored-seat proofs, see the developer docs.
              </p>
            </div>

            <div className="gr-ledger-scroll">
              <table className="gr-ledger-table">
                <thead>
                  <tr>
                    <th style={{ width: "32%" }}>What happened</th>
                    <th style={{ width: "46%" }}>Details</th>
                    <th className="gr-col-link" style={{ width: "22%" }}>Explorer</th>
                  </tr>
                </thead>
                <tbody>
                  {PROOF_ROWS.map((row) => (
                    <tr key={row.label}>
                      <th scope="row" style={{ fontWeight: 500 }}>{row.label}</th>
                      <td className="gr-col-env">{row.detail}</td>
                      <td className="gr-col-link">
                        <a
                          href={row.href}
                          target="_blank"
                          rel="noreferrer"
                          className="gr-text-link"
                        >
                          {row.linkLabel}
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: 22, display: "flex", gap: 20, flexWrap: "wrap" }}>
              <Link to="/docs/contracts" onNavigate={onNavigate} className="gr-text-link">
                See all deployed contracts in Docs
              </Link>
              <a
                href={STELLAR_ESCROW_ROUTER_URL}
                target="_blank"
                rel="noreferrer"
                className="gr-text-link"
              >
                View escrow contract on stellar.expert
              </a>
            </div>
          </div>
        </section>

        {/* 5 · FAQ — 4 plain questions */}
        <section id="faq" className="gr-band gr-band-b">
          <div className="gr-shell">
            <div className="gr-faq-grid">
              <div>
                <span className="gr-eyebrow">FAQ</span>
                <h2 className="gr-display gr-display-md" style={{ marginTop: 12 }}>
                  Common questions.
                </h2>
              </div>

              <div className="gr-faq-list">
                {FAQ_ITEMS.map((item) => (
                  <details key={item.q} className="gr-faq-details">
                    <summary>{item.q}</summary>
                    <p>{item.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        <figure className="gr-plate-wide">
          <img
            src="/scene-footer.webp"
            alt=""
            width={1672}
            height={941}
            loading="lazy"
          />
        </figure>

        {/* FOOTER */}
        <footer className="gr-colophon">
          <div className="gr-shell">
            <div className="gr-colophon-cta">
              <span className="gr-eyebrow">Stellar Hacks · Full Orbit</span>
              <h2 className="gr-display gr-display-lg" style={{ marginTop: 12, maxWidth: 680 }}>
                Check the payment. Then check who opened the door.
              </h2>
              <div className="gr-colophon-links-row">
                <Link
                  to={APPROVED_RECEIPT_PATH}
                  onNavigate={onNavigate}
                  className="gr-btn-light gr-btn-light-lg"
                >
                  See a live receipt
                </Link>
                <Link to={DECLINED_RECEIPT_PATH} onNavigate={onNavigate} className="gr-text-link">
                  See a declined receipt
                </Link>
                <Link to="/@studio" onNavigate={onNavigate} className="gr-text-link">
                  Try the checkout
                </Link>
                <Link to="/docs" onNavigate={onNavigate} className="gr-text-link">
                  Read docs
                </Link>
              </div>
            </div>

            <div className="gr-footer-grid">
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <Link to="/" onNavigate={onNavigate} className="gr-brand">
                  <BrandMark />
                  Grantis
                </Link>
                <p className="gr-footer-note">
                  Testnet-only prototype using test tokens only. No mainnet service or security
                  audit is claimed.
                </p>
              </div>

              <div className="gr-footer-col">
                <h5>Product</h5>
                <Link to="/@studio" onNavigate={onNavigate}>
                  Checkout
                </Link>
                <Link to={APPROVED_RECEIPT_PATH} onNavigate={onNavigate}>
                  Live receipt
                </Link>
                <Link to={DECLINED_RECEIPT_PATH} onNavigate={onNavigate}>
                  Declined receipt (refunded)
                </Link>
                <Link to="/app/studio" onNavigate={onNavigate}>
                  Studio queue
                </Link>
                <Link to="/connect" onNavigate={onNavigate}>
                  Sign in
                </Link>
              </div>

              <div className="gr-footer-col">
                <h5>Documentation</h5>
                <Link to="/docs" onNavigate={onNavigate}>
                  Docs overview
                </Link>
                <Link to="/docs/contracts" onNavigate={onNavigate}>
                  Contracts
                </Link>
                <Link to="/docs/sdk" onNavigate={onNavigate}>
                  @grantis-stellar/sdk
                </Link>
              </div>

              <div className="gr-footer-col">
                <h5>Explorers</h5>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">
                  GitHub repo
                </a>
                <a href={STELLAR_ESCROW_ROUTER_URL} target="_blank" rel="noreferrer">
                  Escrow router
                </a>
                <a href={STELLAR_ROUTER_URL} target="_blank" rel="noreferrer">
                  Multi-chain router
                </a>
                <a href={FUJI_RECEIVER_URL} target="_blank" rel="noreferrer">
                  Fuji receiver
                </a>
                <a href={BASE_RECEIVER_URL} target="_blank" rel="noreferrer">
                  Base Sepolia receiver
                </a>
                <a href={SEPOLIA_RECEIVER_URL} target="_blank" rel="noreferrer">
                  Sepolia receiver
                </a>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
