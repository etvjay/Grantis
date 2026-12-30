import { useMemo, useState } from "react";
import {
  ArrowSquareOutIcon,
  CheckIcon,
  CopyIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react";
import { BrandMark } from "../components/AppHeader";
import { Link } from "../routing/router";
import "../docs.css";

interface DocSection {
  id: string;
  group: string;
  title: string;
  shortDesc: string;
  toc: { id: string; label: string }[];
}

const API_BASE =
  "https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech";

const EXPLORER = {
  stellarTx: (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`,
  stellarContract: (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`,
  fujiTx: (hash: string) => `https://testnet.snowtrace.io/tx/${hash}`,
  fujiAddress: (addr: string) => `https://testnet.snowtrace.io/address/${addr}`,
  baseTx: (hash: string) => `https://sepolia.basescan.org/tx/${hash}`,
  baseAddress: (addr: string) => `https://sepolia.basescan.org/address/${addr}`,
  sepoliaTx: (hash: string) => `https://sepolia.etherscan.io/tx/${hash}`,
  sepoliaAddress: (addr: string) => `https://sepolia.etherscan.io/address/${addr}`,
};

const DOC_SECTIONS: DocSection[] = [
  {
    id: "overview",
    group: "Get started",
    title: "Introduction",
    shortDesc:
      "Separate payment settlement from access approval across Stellar Testnet, Avalanche Fuji, Base Sepolia, and Ethereum Sepolia.",
    toc: [
      { id: "core-rule", label: "Core rule" },
      { id: "actors", label: "Actors and responsibilities" },
      { id: "start-here", label: "Start here" },
    ],
  },
  {
    id: "quickstart",
    group: "Get started",
    title: "Verify your first order",
    shortDesc:
      "Read a live receipt, verify its post-quantum attestation, and check a pass in under two minutes.",
    toc: [
      { id: "before-you-start", label: "Before you start" },
      { id: "run-example", label: "Run the smallest working example" },
      { id: "check-result", label: "Check the result" },
      { id: "next-step", label: "Next step" },
    ],
  },
  {
    id: "architecture",
    group: "Concepts",
    title: "How orders and routes work",
    shortDesc:
      "Trace how one payment lands on Stellar Testnet and how approval grants a 30-day pass (Stellar payments get a pass on Stellar; payments from other chains get a pass on Avalanche Fuji).",
    toc: [
      { id: "pass-destinations", label: "Four live pass destinations" },
      { id: "route-map", label: "Route map and flows" },
      { id: "ui-graph", label: "Client state graph" },
    ],
  },
  {
    id: "proofs",
    group: "Concepts",
    title: "How PQC and ZK proofs work",
    shortDesc:
      "Understand hybrid Ed25519 + ML-DSA-65 receipt attestations and single-use Groth16 eligibility proofs.",
    toc: [
      { id: "pqc-attestor", label: "Hybrid receipt attestation" },
      { id: "zk-seat", label: "Groth16 sponsored-seat proof" },
    ],
  },
  {
    id: "paths",
    group: "Guides",
    title: "Verify happy and failure paths",
    shortDesc:
      "Reproduce every passing settlement, pass grant, and fail-closed guard against live testnets.",
    toc: [
      { id: "happy-paths", label: "Happy paths" },
      { id: "failure-paths", label: "Failure and recovery paths" },
    ],
  },
  {
    id: "sdk",
    group: "Reference",
    title: "@grantis-stellar/sdk",
    shortDesc:
      "TypeScript SDK for buyer receipts, studio approvals, fail-closed access reads, and proof verification.",
    toc: [
      { id: "sdk-install", label: "Install" },
      { id: "sdk-merchant", label: "merchant client" },
      { id: "sdk-settlement", label: "settlement client" },
      { id: "sdk-user", label: "user client" },
    ],
  },
  {
    id: "api",
    group: "Reference",
    title: "REST API",
    shortDesc:
      "Public and authenticated HTTP endpoints hosted on the live Neon Function API.",
    toc: [
      { id: "api-base", label: "Base URL" },
      { id: "api-endpoints", label: "Endpoints" },
      { id: "api-examples", label: "Request examples" },
      { id: "api-errors", label: "Error codes" },
    ],
  },
  {
    id: "contracts",
    group: "Contracts",
    title: "Deployed testnet contracts",
    shortDesc:
      "Active Stellar Testnet and EVM testnet addresses for the multi-chain router, receivers, and supporting contracts.",
    toc: [
      { id: "multichain-router", label: "GrantisMultiChainRouter & receivers" },
      { id: "supporting-contracts", label: "Supporting Stellar & Fuji contracts" },
      { id: "archived-v1", label: "Archived contracts" },
    ],
  },
];

function CodeBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard errors.
    }
  }

  return (
    <div className="gd-code-wrap">
      <div className="gd-code-head">
        <span>{label}</span>
        <button type="button" className="gd-copy-btn" onClick={() => void copy()}>
          {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="gr-inline-link">
      {children} <ArrowSquareOutIcon size={12} aria-hidden="true" />
    </a>
  );
}

function TabGroup({
  tabs,
}: {
  tabs: { id: string; label: string; content: React.ReactNode }[];
}) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const current = tabs.find((t) => t.id === active) ?? tabs[0];

  return (
    <div className="gd-tabs">
      <div className="gd-tab-bar" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={current?.id === tab.id}
            className={`gd-tab-btn${current?.id === tab.id ? " active" : ""}`}
            onClick={() => setActive(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="gd-tab-panel" role="tabpanel">
        {current?.content}
      </div>
    </div>
  );
}

const PASS_DESTINATIONS = [
  {
    network: "Stellar Testnet",
    axelarKey: "local (native)",
    contract: "CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO",
    contractUrl: EXPLORER.stellarContract(
      "CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO",
    ),
    deployTx: "c2b0008e5aea81eb5d35efad2daa70365ccad863c6f9a9b5740b2a00ed35dc98",
    deployUrl: EXPLORER.stellarTx(
      "c2b0008e5aea81eb5d35efad2daa70365ccad863c6f9a9b5740b2a00ed35dc98",
    ),
    wireLabel: "Grant tx",
    wireTx: "5e6ad393801fb5e70fc5b49a14497b41e6b8f75a31b7fd6984f3748f6c2b17f9",
    wireUrl: EXPLORER.stellarTx(
      "5e6ad393801fb5e70fc5b49a14497b41e6b8f75a31b7fd6984f3748f6c2b17f9",
    ),
    note: "Native 30-day pass verified for @pilot (expires_at 1800996665). Duplicate order_key reverts Error(Contract, #5).",
  },
  {
    network: "Avalanche Fuji",
    axelarKey: "Avalanche",
    contract: "0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5",
    contractUrl: EXPLORER.fujiAddress("0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5"),
    deployTx: "0x0144ff6202b87c9ba7f24e29ad3ad78f14576f9d860b6653dc019ea6a274ddca",
    deployUrl: EXPLORER.fujiTx(
      "0x0144ff6202b87c9ba7f24e29ad3ad78f14576f9d860b6653dc019ea6a274ddca",
    ),
    wireLabel: "set_destination",
    wireTx: "1089b3295e2ace1e7005ad7c5fb8792a10c8dd932b518f7eff1f16f1c9d203e0",
    wireUrl: EXPLORER.stellarTx(
      "1089b3295e2ace1e7005ad7c5fb8792a10c8dd932b518f7eff1f16f1c9d203e0",
    ),
    note: "Bound to router (0xec99b1…06f). Registered routeHash 0x452fa7…b6e4.",
  },
  {
    network: "Base Sepolia",
    axelarKey: "base-sepolia",
    contract: "0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc",
    contractUrl: EXPLORER.baseAddress("0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc"),
    deployTx: "0x0afc26bb610d9a62e2bebe03c8cc5f16a1a798480d293ef4408f056ebcc7a9d2",
    deployUrl: EXPLORER.baseTx(
      "0x0afc26bb610d9a62e2bebe03c8cc5f16a1a798480d293ef4408f056ebcc7a9d2",
    ),
    wireLabel: "set_destination",
    wireTx: "3459f8efeaaaa1d951b49b94879cc844e1aca3110e2ccfaa5586a2ef29207fac",
    wireUrl: EXPLORER.stellarTx(
      "3459f8efeaaaa1d951b49b94879cc844e1aca3110e2ccfaa5586a2ef29207fac",
    ),
    note: "Bound to router (0x1bb621…1e3). Registered routeHash 0x4827ba…caf9.",
  },
  {
    network: "Ethereum Sepolia",
    axelarKey: "ethereum-sepolia",
    contract: "0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4",
    contractUrl: EXPLORER.sepoliaAddress("0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4"),
    deployTx: "0x2db8b8f2fea64c7b75c46b55e74e5304898f600354195470b136ac4b93087f9b",
    deployUrl: EXPLORER.sepoliaTx(
      "0x2db8b8f2fea64c7b75c46b55e74e5304898f600354195470b136ac4b93087f9b",
    ),
    wireLabel: "set_destination",
    wireTx: "b9e3911080c7a64336aa9306f6219f2a7e7ffe6d59f8bbf96c459da21127ae85",
    wireUrl: EXPLORER.stellarTx(
      "b9e3911080c7a64336aa9306f6219f2a7e7ffe6d59f8bbf96c459da21127ae85",
    ),
    note: "Bound to router (0x93a368…527). Registered routeHash 0xae312a…6da5.",
  },
] as const;

export function DocsPage({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate: (to: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const currentIdx = Math.max(
    0,
    DOC_SECTIONS.findIndex((s) => s.id === slug),
  );
  const current = DOC_SECTIONS[currentIdx] ?? DOC_SECTIONS[0];
  const prev = currentIdx > 0 ? DOC_SECTIONS[currentIdx - 1] : null;
  const next = currentIdx < DOC_SECTIONS.length - 1 ? DOC_SECTIONS[currentIdx + 1] : null;

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? DOC_SECTIONS.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.group.toLowerCase().includes(q) ||
            s.shortDesc.toLowerCase().includes(q),
        )
      : DOC_SECTIONS;
    const map = new Map<string, DocSection[]>();
    for (const item of filtered) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [query]);

  return (
    <div className="gd-shell">
      <header className="gd-topbar">
        <div className="gd-topbar-left">
          <Link to="/" onNavigate={onNavigate} className="gr-brand">
            <BrandMark />
            Grantis
          </Link>
          <span className="gd-badge">Docs</span>
        </div>

        <label className="gd-search" aria-label="Search docs">
          <MagnifyingGlassIcon size={14} aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search guides, SDK, API…"
          />
        </label>

        <div className="gd-topbar-actions">
          <button
            type="button"
            className="gd-mobile-nav-toggle"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((v) => !v)}
          >
            {mobileNavOpen ? "Hide menu" : "Menu"}
          </button>
          <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-ghost">
            Try the checkout
          </Link>
          <Link to="/app/studio" onNavigate={onNavigate} className="gr-btn-copper">
            Open Studio
          </Link>
        </div>
      </header>

      <div className="gd-layout">
        <aside
          className={`gd-sidebar${mobileNavOpen ? " is-open" : ""}`}
          aria-label="Documentation navigation"
        >
          {groups.map(([group, items]) => (
            <div key={group} className="gd-nav-group">
              <div className="gd-nav-group-title">{group}</div>
              {items.map((item) => (
                <Link
                  key={item.id}
                  to={item.id === "overview" ? "/docs" : `/docs/${item.id}`}
                  onNavigate={(to) => {
                    setMobileNavOpen(false);
                    onNavigate(to);
                  }}
                  className={`gd-nav-link${current.id === item.id ? " active" : ""}`}
                >
                  {item.title}
                </Link>
              ))}
            </div>
          ))}
        </aside>

        <main className="gd-main">
          <div className="gd-eyebrow">{current.group}</div>
          <h1 className="gd-h1">{current.title}</h1>
          <p className="gd-lead">{current.shortDesc}</p>

          {current.id === "overview" && (
            <>
              <div className="gd-callout" id="core-rule">
                <strong>Paid is not granted.</strong> A buyer pays 10 test USDC from a Stellar
                wallet or an EVM wallet on Avalanche Fuji, Base Sepolia, or Ethereum Sepolia. The
                money is held on Stellar Testnet. Access stays <em>Paid · awaiting approval</em>{" "}
                until the studio explicitly approves. Stellar payments get a pass on Stellar.
                Payments from other chains get a pass on Avalanche Fuji.
              </div>
              <p className="gd-p">
                Every order has one order ID and one public receipt URL (
                <code>/r/:orderId</code>). Buyers see settlement and access as two separate facts,
                so nobody pays twice while waiting for approval.
              </p>

              <h2 className="gd-h2" id="actors">Actors and responsibilities</h2>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>Actor</th>
                      <th>Responsibility</th>
                      <th>Observable result</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Buyer</td>
                      <td>
                        Pays 10 test USDC at <code>/@studio</code> from Stellar Testnet, Avalanche
                        Fuji, Base Sepolia, or Ethereum Sepolia.
                      </td>
                      <td>
                        Gets a reopenable <code>/r/:orderId</code> receipt showing{" "}
                        <em>Paid · awaiting approval</em>.
                      </td>
                    </tr>
                    <tr>
                      <td>Studio operator</td>
                      <td>
                        Reviews settled orders in <code>/app/studio</code> and explicitly signs
                        approval (Varial / Freighter on Stellar Testnet).
                      </td>
                      <td>
                        Releases escrow and grants a 30-day pass on Stellar for Stellar payments, or
                        dispatches via Axelar GMP to Avalanche Fuji for other chains.
                      </td>
                    </tr>
                    <tr>
                      <td>Verifier / app</td>
                      <td>
                        Reads live pass status via <code>GET /v1/access/:wallet</code> or{" "}
                        <code>@grantis-stellar/sdk</code>.
                      </td>
                      <td>
                        Receives verified pass state, or <code>HTTP 503 access_unavailable</code>{" "}
                        when the RPC cannot confirm.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h2 className="gd-h2" id="start-here">Start here</h2>
              <div className="gd-cards">
                <Link to="/docs/quickstart" onNavigate={onNavigate} className="gd-card">
                  <h3>Verify your first order</h3>
                  <p>Read a live receipt and verify its attestation using SDK, cURL, or CLI.</p>
                </Link>
                <Link to="/docs/architecture" onNavigate={onNavigate} className="gd-card">
                  <h3>How orders and routes work</h3>
                  <p>Inspect all four live pass destinations and the end-to-end route map.</p>
                </Link>
                <Link to="/docs/contracts" onNavigate={onNavigate} className="gd-card">
                  <h3>Deployed testnet contracts</h3>
                  <p>Look up router, receiver, PQC, and ZK addresses with explorer links.</p>
                </Link>
                <Link to="/docs/sdk" onNavigate={onNavigate} className="gd-card">
                  <h3>@grantis-stellar/sdk</h3>
                  <p>Install the published npm package and call merchant, settlement, or user APIs.</p>
                </Link>
              </div>
            </>
          )}

          {current.id === "quickstart" && (
            <>
              <div className="gd-callout warn" id="before-you-start">
                <strong>Before you start:</strong> Grantis runs on testnets only. Do not send real
                USDC or connect a mainnet wallet with real funds. No API keys or wallet extensions
                are required to read the live receipt or run the verifier.
              </div>
              <p className="gd-p">
                If you want to run the workspace locally, use Node.js 20+ and <code>pnpm</code>. If
                you only want to verify the live API and contracts, skip straight to step 1.
              </p>

              <h2 className="gd-h2" id="run-example">Run the smallest working example</h2>
              <TabGroup
                tabs={[
                  {
                    id: "sdk",
                    label: "TypeScript SDK",
                    content: (
                      <CodeBlock
                        label="npm + node (verified against @grantis-stellar/sdk@0.1.1)"
                        code={`npm install @grantis-stellar/sdk

node --input-type=module -e '
import { createGrantisClient } from "@grantis-stellar/sdk";

const client = createGrantisClient({
  baseUrl: "${API_BASE}",
});

const { order } = await client.user.getReceipt("ord_c15d545bb494");
const { attestation, issuerPublicKeys } = await client.settlement.getOrderAttestation("ord_c15d545bb494");
const check = client.settlement.verifyAttestationLocal(attestation, issuerPublicKeys);

console.log({ id: order.id, status: order.status, pqcValid: check.valid });
'`}
                      />
                    ),
                  },
                  {
                    id: "curl",
                    label: "cURL",
                    content: (
                      <CodeBlock
                        label="shell"
                        code={`API="${API_BASE}"

# 1. Read a live order receipt
curl -sS "$API/v1/orders/ord_c15d545bb494"

# 2. Check a Fuji pass (direct RPC read, fail-closed on outage)
curl -sS "$API/v1/access/0x000000000000000000000000000000000000dead"`}
                      />
                    ),
                  },
                  {
                    id: "local",
                    label: "Local repo",
                    content: (
                      <CodeBlock
                        label="shell"
                        code={`pnpm install
node scripts/verify-live.mjs   # 29 passed, 0 failed against public testnets
pnpm test:all                  # protocol (15) + sdk (1) + api (11) + workers (6) + web (7) + web build`}
                      />
                    ),
                  },
                ]}
              />

              <h2 className="gd-h2" id="check-result">Check the result</h2>
              <ol className="gd-steps">
                <li>
                  <strong>Receipt read returns HTTP 200</strong> with{" "}
                  <code>id: &quot;ord_c15d545bb494&quot;</code> and separate settlement and access
                  fields.
                </li>
                <li>
                  <strong>Attestation check returns valid: true</strong> with both{" "}
                  <code>ed25519Valid: true</code> and <code>mlDsa65Valid: true</code>.
                </li>
                <li>
                  <strong>Access read returns source: &quot;avalanche-fuji-direct&quot;</strong>{" "}
                  and the <code>checkedBlock</code> number it verified against. If the RPC is
                  unreachable, the API returns <code>HTTP 503 access_unavailable</code> rather than{" "}
                  <code>false</code>.
                </li>
              </ol>

              <h2 className="gd-h2" id="next-step">Next step</h2>
              <p className="gd-p">
                Open the live{" "}
                <Link
                  to="/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e"
                  onNavigate={onNavigate}
                  className="gr-inline-link"
                >
                  approved escrow receipt
                </Link>{" "}
                or{" "}
                <Link
                  to="/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6"
                  onNavigate={onNavigate}
                  className="gr-inline-link"
                >
                  declined (refunded) receipt
                </Link>
                , or read{" "}
                <Link to="/docs/paths" onNavigate={onNavigate} className="gr-inline-link">
                  Verify happy and failure paths
                </Link>{" "}
                to inspect every on-chain guard.
              </p>
            </>
          )}

          {current.id === "architecture" && (
            <>
              <p className="gd-p">
                Payment settlement and pass issuance follow two independent tracks linked by one
                order ID. Buyers on Stellar Testnet pay into <code>GrantisEscrowRouter</code>, which
                holds 10 USDC until the studio approves or declines (with a full refund on decline
                or after 24 hours). Buyers on other chains settle via Circle CCTP V2 into Stellar
                Testnet in beta. Stellar payments get a pass on Stellar. Payments from other chains
                get a pass on Avalanche Fuji.
              </p>

              <h2 className="gd-h2" id="pass-destinations">Four live pass destinations</h2>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>Destination chain</th>
                      <th>Route key</th>
                      <th>Contract &amp; verification</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PASS_DESTINATIONS.map((dest) => (
                      <tr key={dest.network}>
                        <td>
                          <strong>{dest.network}</strong>
                        </td>
                        <td className="gd-mono">{dest.axelarKey}</td>
                        <td>
                          <div className="gd-mono">
                            <ExternalLink href={dest.contractUrl}>{dest.contract}</ExternalLink>
                          </div>
                          <div style={{ fontSize: 12, marginTop: 4, color: "#94a3b8" }}>
                            {dest.note}{" "}
                            <ExternalLink href={dest.deployUrl}>Deploy tx</ExternalLink>
                            {" · "}
                            <ExternalLink href={dest.wireUrl}>{dest.wireLabel}</ExternalLink>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h2 className="gd-h2" id="route-map">Route map and flows</h2>
              <p className="gd-p">
                Every navigation element uses native anchor links with History API back/forward
                support, clickable breadcrumbs, and a workspace switcher.
              </p>
              <div className="gd-diagram-box">
                <img src="/route-map.svg" alt="Grantis Route Map and Happy/Failure Paths" />
              </div>

              <h2 className="gd-h2" id="ui-graph">Client state graph</h2>
              <p className="gd-p">
                Directed graph showing how the web app connects routing, wallet adapters, the live
                Neon Function API, and local demo fallback state.
              </p>
              <div className="gd-diagram-box">
                <img src="/ui-graph.svg" alt="Grantis UI Component Node-Edge Graph" />
              </div>
            </>
          )}

          {current.id === "proofs" && (
            <>
              <h2 className="gd-h2" id="pqc-attestor">Hybrid receipt attestation (Ed25519 + ML-DSA-65)</h2>
              <p className="gd-p">
                Every order receipt can be attested with both a classic Ed25519 signature and a
                FIPS 204 ML-DSA-65 post-quantum signature generated by{" "}
                <code>@noble/post-quantum</code>. Verification runs both locally in{" "}
                <code>@grantis-stellar/sdk</code> and on-chain on Soroban Protocol 30 via{" "}
                <code>GrantisPqAttestor</code>.
              </p>
              <p className="gd-p">
                Test attestation showing the contract can verify this signature type:{" "}
                <ExternalLink
                  href={EXPLORER.stellarTx(
                    "9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb",
                  )}
                >
                  tx 9ea2ffe9…ec1eb
                </ExternalLink>
                .
              </p>

              <h2 className="gd-h2" id="zk-seat">Groth16 sponsored-seat proof</h2>
              <p className="gd-p">
                Sponsored seats are a separate Stellar Testnet flow for cohort cancellations (2
                student + 2 sponsor = 4 test USDC, refunded 2 + 2 with contract balance 0).{" "}
                <code>GrantisSponsoredSeatZk</code> verifies Poseidon Merkle inclusion and a
                single-use nullifier generated with Circom 2.2.2 and snarkjs (2,162 R1CS
                constraints).
              </p>
              <p className="gd-p">
                Live verified proof:{" "}
                <ExternalLink
                  href={EXPLORER.stellarTx(
                    "f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4",
                  )}
                >
                  tx f76bb22a…91f4
                </ExternalLink>
                . Replaying the same nullifier reverts with <code>Error(Contract, #4)</code>; a
                tampered Merkle root reverts with <code>Error(Contract, #3)</code>.
              </p>
            </>
          )}

          {current.id === "paths" && (
            <>
              <div className="gd-callout danger">
                <strong>Fail-closed access rule:</strong> When an EVM RPC fails or times out,{" "}
                <code>GET /v1/access/:wallet</code> returns{" "}
                <code>HTTP 503 access_unavailable</code>. It never reports{" "}
                <code>active: false</code> on an outage.
              </div>

              <h2 className="gd-h2" id="happy-paths">Happy paths</h2>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>Flow</th>
                      <th>Observed testnet evidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><span className="gd-badge-inline">Happy</span></td>
                      <td>Stellar Testnet escrow (pay, approve, decline &amp; refund)</td>
                      <td>
                        Approved:{" "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "fa7a9fbe9b676d1bf9d349056997df344df2b7888981d01b4a53bffd7821b073",
                          )}
                        >
                          pay fa7a9fbe…b073
                        </ExternalLink>
                        {" · "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "8f37015e9ad8c8f2c6f0fe43a772b6900e3c6b22a9078e67e6f79aa53c97ff4a",
                          )}
                        >
                          approve 8f37015e…ff4a
                        </ExternalLink>
                        . Declined:{" "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "9edb5a554589ebd2ebb47d4b14d0f180ea393a3e7354152a0b777a617e74881c",
                          )}
                        >
                          pay 9edb5a55…881c
                        </ExternalLink>
                        {" · "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "2a6dcbee7b5314a14f3f2ef27ecfb68f16becdc4619176a77a49b1d140ed28cc",
                          )}
                        >
                          refund 2a6dcbee…28cc
                        </ExternalLink>
                        .
                      </td>
                    </tr>
                    <tr>
                      <td><span className="gd-badge-inline">Happy</span></td>
                      <td>Cross-chain settlement (beta: Fuji, Sepolia, Base Sepolia → Stellar)</td>
                      <td>
                        Exact 10.0000000 USDC settled via <code>CctpForwarder</code> using a unique
                        invoice <code>M</code>-address.
                      </td>
                    </tr>
                    <tr>
                      <td><span className="gd-badge-inline">Happy</span></td>
                      <td>Stellar-native 30-day pass grant</td>
                      <td>
                        <code>GrantisMultiChainRouter</code> granted 30d to <code>@pilot</code> (
                        <code>expires_at: 1800996665</code>).{" "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "5e6ad393801fb5e70fc5b49a14497b41e6b8f75a31b7fd6984f3748f6c2b17f9",
                          )}
                        >
                          tx 5e6ad393…17f9
                        </ExternalLink>
                      </td>
                    </tr>
                    <tr>
                      <td><span className="gd-badge-inline">Happy</span></td>
                      <td>Axelar GMP pass activation (Avalanche Fuji)</td>
                      <td>
                        Studio approval activates a 30-day pass on Fuji without moving extra funds.{" "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00",
                          )}
                        >
                          tx 207cac90…7b00
                        </ExternalLink>
                      </td>
                    </tr>
                    <tr>
                      <td><span className="gd-badge-inline">Happy</span></td>
                      <td>Hybrid ML-DSA-65 + Ed25519 attestation</td>
                      <td>
                        Test attestation showing the contract can verify this signature type.{" "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb",
                          )}
                        >
                          tx 9ea2ffe9…ec1eb
                        </ExternalLink>
                      </td>
                    </tr>
                    <tr>
                      <td><span className="gd-badge-inline">Happy</span></td>
                      <td>Circom 2.2.2 BN254 Groth16 ZK proof</td>
                      <td>
                        Poseidon Merkle inclusion + nullifier verified on Soroban.{" "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4",
                          )}
                        >
                          tx f76bb22a…91f4
                        </ExternalLink>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h2 className="gd-h2" id="failure-paths">Failure and recovery paths</h2>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>Failure condition</th>
                      <th>Enforced behavior</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><span className="gd-badge-inline guard">Guard</span></td>
                      <td>Duplicate pass grant on same <code>order_key</code></td>
                      <td>
                        Reverts on-chain with <code>Error(Contract, #5)</code> on{" "}
                        <code>GrantisMultiChainRouter</code>.
                      </td>
                    </tr>
                    <tr>
                      <td><span className="gd-badge-inline guard">Guard</span></td>
                      <td>Approval attempted before payment settles</td>
                      <td>
                        Blocked by API with <code>HTTP 409</code>; receipt remains{" "}
                        <em>Paid · awaiting approval</em>.
                      </td>
                    </tr>
                    <tr>
                      <td><span className="gd-badge-inline guard">Guard</span></td>
                      <td>RPC outage during access check</td>
                      <td>
                        <code>GET /v1/access/:wallet</code> returns{" "}
                        <code>HTTP 503 access_unavailable</code>.
                      </td>
                    </tr>
                    <tr>
                      <td><span className="gd-badge-inline guard">Guard</span></td>
                      <td>Amount mismatch or missed settlement deadline</td>
                      <td>
                        Worker moves order to <code>in_review</code>;{" "}
                        <code>pnpm recover:order</code> resumes without double charging.
                      </td>
                    </tr>
                    <tr>
                      <td><span className="gd-badge-inline guard">Guard</span></td>
                      <td>Daily instructor cap exceeded</td>
                      <td>
                        Postgres <code>SELECT FOR UPDATE</code> routes the order to{" "}
                        <code>manual_approval</code>.
                      </td>
                    </tr>
                    <tr>
                      <td><span className="gd-badge-inline guard">Guard</span></td>
                      <td>ZK replay or tampered Merkle root</td>
                      <td>
                        Reverts with <code>Error(Contract, #4)</code> (replay) or{" "}
                        <code>Error(Contract, #3)</code> (bad root).
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          {current.id === "sdk" && (
            <>
              <div className="gd-callout" id="sdk-install">
                <strong>Published on npm:</strong> Install{" "}
                <code>@grantis-stellar/sdk@0.1.1</code> (depends on{" "}
                <code>@grantis-stellar/protocol@0.1.1</code>). Subpath exports: <code>.</code>,{" "}
                <code>./merchant</code>, <code>./settlement</code>, and <code>./user</code>.
              </div>
              <CodeBlock
                label="install"
                code={`npm install @grantis-stellar/sdk
# or
pnpm add @grantis-stellar/sdk`}
              />

              <h2 className="gd-h2" id="sdk-merchant">merchant client</h2>
              <p className="gd-p">
                Pass <code>operatorToken</code> to <code>createGrantisClient()</code> for protected
                studio actions: approval challenges, payout caps, and sponsored cohort roots.
              </p>
              <CodeBlock
                label="@grantis-stellar/sdk/merchant"
                code={`const studio = await grantis.merchant.resolveHandle("@studio");
const { orders } = await grantis.merchant.listOrders({ grantStatus: "awaiting_approval" });

const challenge = await grantis.merchant.getApprovalChallenge(orderId);
await grantis.merchant.submitApprovalTx(orderId, stellarTxHash);`}
              />

              <h2 className="gd-h2" id="sdk-settlement">settlement client</h2>
              <p className="gd-p">
                Read routes, convert USDC base units without rounding (6 decimals on EVM, 7 on
                Stellar), verify hybrid attestations locally, and perform fail-closed pass checks.
              </p>
              <CodeBlock
                label="@grantis-stellar/sdk/settlement"
                code={`const { routes } = await grantis.settlement.getSupportedRoutes();
const stellarUnits = grantis.settlement.toStellarUnits(10_000_000n); // "100000000"

// Throws on HTTP 503 access_unavailable — never returns false on RPC error
const access = await grantis.settlement.verifyAccess("0x000000000000000000000000000000000000dead");

const { attestation, issuerPublicKeys } = await grantis.settlement.getOrderAttestation("ord_c15d545bb494");
const verified = grantis.settlement.verifyAttestationLocal(attestation, issuerPublicKeys);`}
              />

              <h2 className="gd-h2" id="sdk-user">user client</h2>
              <p className="gd-p">
                Create orders, fetch public two-track receipts, and build or verify single-use
                eligibility proofs.
              </p>
              <CodeBlock
                label="@grantis-stellar/sdk/user"
                code={`const { order, receiptToken } = await grantis.user.createOrder({
  buyerFujiWallet: "0x...",
  merchantHandle: "@studio",
});
const receipt = await grantis.user.getReceipt(order.id, receiptToken);

// Missing orders reject with status 404
try {
  await grantis.user.getReceipt("does-not-exist");
} catch (err) {
  console.error(err.status); // 404
}`}
              />
            </>
          )}

          {current.id === "api" && (
            <>
              <h2 className="gd-h2" id="api-base">Base URL</h2>
              <CodeBlock label="live neon function api" code={API_BASE} />

              <h2 className="gd-h2" id="api-endpoints">Endpoints</h2>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>Method</th>
                      <th>Path</th>
                      <th>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/health</td><td>Liveness probe.</td></tr>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/v1/routes</td><td>Supported CCTP V2 and pass routes (4 live testnet routes).</td></tr>
                    <tr><td className="gd-mono">POST</td><td className="gd-mono">/v1/orders</td><td>Create an order with a unique invoice <code>M</code>-address and receipt token.</td></tr>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/v1/orders/:id</td><td>Public two-track receipt lookup (no auth required).</td></tr>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/v1/access/:wallet</td><td>Direct pass read (fail-closed <code>HTTP 503</code> on RPC failure).</td></tr>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/v1/members/:handle/resource</td><td>SIWE + active pass gated studio resource.</td></tr>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/v1/orders/:id/attestation</td><td>Hybrid Ed25519 + ML-DSA-65 receipt attestation.</td></tr>
                    <tr><td className="gd-mono">POST</td><td className="gd-mono">/v1/zk/verify</td><td>Sponsored-seat eligibility proof verifier.</td></tr>
                  </tbody>
                </table>
              </div>

              <h2 className="gd-h2" id="api-examples">Request examples</h2>
              <CodeBlock
                label="curl"
                code={`API="${API_BASE}"

# Happy path: public receipt (200)
curl -sS "$API/v1/orders/ord_c15d545bb494"

# Happy path: direct pass check (200, source: avalanche-fuji-direct)
curl -sS "$API/v1/access/0x000000000000000000000000000000000000dead"

# Failure path: unknown order (404)
curl -i -sS "$API/v1/orders/does-not-exist"`}
              />

              <h2 className="gd-h2" id="api-errors">Error codes</h2>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>HTTP status</th>
                      <th>Code</th>
                      <th>Meaning</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td className="gd-mono">404</td><td className="gd-mono">order_not_found</td><td>No order matches the requested ID.</td></tr>
                    <tr><td className="gd-mono">409</td><td className="gd-mono">invalid_state</td><td>Approval attempted before payment settled.</td></tr>
                    <tr><td className="gd-mono">503</td><td className="gd-mono">access_unavailable</td><td>Pass RPC could not confirm state; fail closed.</td></tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          {current.id === "contracts" && (
            <>
              <h2 className="gd-h2" id="multichain-router">GrantisMultiChainRouter &amp; receivers</h2>
              <p className="gd-p">
                <code>GrantisMultiChainRouter</code> supports both native 30-day passes on Stellar
                Testnet and Axelar GMP pass dispatch to all three registered EVM testnets.
              </p>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>Contract</th>
                      <th>Network</th>
                      <th>Address / ID</th>
                      <th>Transactions</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>GrantisEscrowRouter (v2)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">
                        <ExternalLink
                          href={EXPLORER.stellarContract(
                            "CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6",
                          )}
                        >
                          CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6
                        </ExternalLink>
                      </td>
                      <td style={{ fontSize: 12 }}>
                        Live in checkout ·{" "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "fa7a9fbe9b676d1bf9d349056997df344df2b7888981d01b4a53bffd7821b073",
                          )}
                        >
                          Pay
                        </ExternalLink>
                        {" · "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "8f37015e9ad8c8f2c6f0fe43a772b6900e3c6b22a9078e67e6f79aa53c97ff4a",
                          )}
                        >
                          Approve
                        </ExternalLink>
                        {" · "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "2a6dcbee7b5314a14f3f2ef27ecfb68f16becdc4619176a77a49b1d140ed28cc",
                          )}
                        >
                          Refund
                        </ExternalLink>
                      </td>
                    </tr>
                    <tr>
                      <td>GrantisMultiChainRouter</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">
                        <ExternalLink
                          href={EXPLORER.stellarContract(
                            "CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO",
                          )}
                        >
                          CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO
                        </ExternalLink>
                      </td>
                      <td style={{ fontSize: 12 }}>
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "ff269b340047c478bc95e74ea4a7e606103627b4de0b218ca26655a0d3c2fd5c",
                          )}
                        >
                          WASM
                        </ExternalLink>
                        {" · "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "c2b0008e5aea81eb5d35efad2daa70365ccad863c6f9a9b5740b2a00ed35dc98",
                          )}
                        >
                          Deploy
                        </ExternalLink>
                        {" · "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "86e2333604a2de2531cc28a149860cccf57074bfcb7934fb13442fb87895978a",
                          )}
                        >
                          Init
                        </ExternalLink>
                        {" · "}
                        <ExternalLink
                          href={EXPLORER.stellarTx(
                            "5e6ad393801fb5e70fc5b49a14497b41e6b8f75a31b7fd6984f3748f6c2b17f9",
                          )}
                        >
                          Grant
                        </ExternalLink>
                      </td>
                    </tr>
                    {PASS_DESTINATIONS.filter((d) => d.axelarKey !== "local (native)").map(
                      (dest) => (
                        <tr key={dest.network}>
                          <td>PaidGrantedPass</td>
                          <td>{dest.network}</td>
                          <td className="gd-mono">
                            <ExternalLink href={dest.contractUrl}>{dest.contract}</ExternalLink>
                          </td>
                          <td style={{ fontSize: 12 }}>
                            <ExternalLink href={dest.deployUrl}>Deploy</ExternalLink>
                            {" · "}
                            <ExternalLink href={dest.wireUrl}>{dest.wireLabel}</ExternalLink>
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>

              <h2 className="gd-h2" id="supporting-contracts">Supporting Stellar &amp; Fuji contracts</h2>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>Contract</th>
                      <th>Network</th>
                      <th>Address / ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>PaidGrantedPass (single-chain Fuji)</td>
                      <td>Avalanche Fuji</td>
                      <td className="gd-mono">
                        <ExternalLink
                          href={EXPLORER.fujiAddress("0x580347826406e936213645e79E71434EF7C0593e")}
                        >
                          0x580347826406e936213645e79E71434EF7C0593e
                        </ExternalLink>
                      </td>
                    </tr>
                    <tr>
                      <td>PaidGrantedRouter (single-chain Fuji)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">
                        <ExternalLink
                          href={EXPLORER.stellarContract(
                            "CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD",
                          )}
                        >
                          CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD
                        </ExternalLink>
                      </td>
                    </tr>
                    <tr>
                      <td>GrantisPqAttestor (ML-DSA-65)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">
                        CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB
                      </td>
                    </tr>
                    <tr>
                      <td>GrantisSponsoredSeatZk (Groth16)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">
                        CCTS7WHONUCALO4LAWPFJJPXTK5QUQYZD3FH2PPA3DBMNHMMIGKQ53LG
                      </td>
                    </tr>
                    <tr>
                      <td>GrantisPayoutPolicy</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">
                        CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ
                      </td>
                    </tr>
                    <tr>
                      <td>GrantisWorkshopEscrow</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">
                        CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG
                      </td>
                    </tr>
                    <tr>
                      <td>GrantisSponsoredSeat</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">
                        CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO
                      </td>
                    </tr>
                    <tr>
                      <td>GrantisSponsoredCohort</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">
                        CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY
                      </td>
                    </tr>
                    <tr>
                      <td>GrantisHandleRegistry</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">
                        CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h2 className="gd-h2" id="archived-v1">Archived contracts</h2>
              <p className="gd-p">
                Initial prototype contracts remain on-chain for historical reference only and are
                not used by the active app: Fuji{" "}
                <code className="gd-mono">0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389</code> and
                Stellar{" "}
                <code className="gd-mono">
                  CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD
                </code>
                .
              </p>
            </>
          )}

          <div className="gd-pager">
            {prev ? (
              <Link
                to={prev.id === "overview" ? "/docs" : `/docs/${prev.id}`}
                onNavigate={onNavigate}
                className="gd-pager-link"
              >
                <small>Previous</small>
                <span>← {prev.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link
                to={`/docs/${next.id}`}
                onNavigate={onNavigate}
                className="gd-pager-link next"
              >
                <small>Next</small>
                <span>{next.title} →</span>
              </Link>
            )}
          </div>
        </main>

        <aside className="gd-toc" aria-label="On this page">
          <div className="gd-toc-title">On this page</div>
          {current.toc.map((t) => (
            <a key={t.id} href={`#${t.id}`}>
              {t.label}
            </a>
          ))}
        </aside>
      </div>
    </div>
  );
}
