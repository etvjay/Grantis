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

const DOC_SECTIONS: DocSection[] = [
  {
    id: "overview",
    group: "Get Started",
    title: "Introduction",
    shortDesc: "One link. One order. One proof. Paid is not granted.",
    toc: [
      { id: "core-invariant", label: "Core invariant" },
      { id: "quick-links", label: "Quick links" },
    ],
  },
  {
    id: "quickstart",
    group: "Get Started",
    title: "Quickstart",
    shortDesc: "Run Grantis locally or call the live Neon Function API in under 2 minutes.",
    toc: [
      { id: "install", label: "Install & run" },
      { id: "env-vars", label: "Environment variables" },
    ],
  },
  {
    id: "architecture",
    group: "Architecture",
    title: "Route Map & UI Graph",
    shortDesc: "Interactive node-and-edge graph of every route, happy path, and failure guard.",
    toc: [
      { id: "route-map", label: "Route map & flows" },
      { id: "ui-graph", label: "UI component graph" },
    ],
  },
  {
    id: "paths",
    group: "Architecture",
    title: "Happy & Failure Paths",
    shortDesc: "Verified testnet behaviors for both successful orders and fail-closed recoveries.",
    toc: [
      { id: "happy-paths", label: "Happy paths" },
      { id: "failure-paths", label: "Failure & recovery paths" },
    ],
  },
  {
    id: "contracts",
    group: "Architecture",
    title: "Live Testnet Contracts",
    shortDesc: "Active Stellar & Avalanche Fuji deployments, including Protocol 30 PQC & Groth16 ZK.",
    toc: [
      { id: "active-deployments", label: "Active deployments" },
      { id: "archived-v1", label: "Archived history" },
    ],
  },
  {
    id: "sdk",
    group: "SDKs",
    title: "@grantis-stellar/sdk",
    shortDesc: "Unified TypeScript SDK for merchant, settlement, and user workflows.",
    toc: [
      { id: "sdk-install", label: "Install & exports" },
      { id: "sdk-merchant", label: "Merchant client" },
      { id: "sdk-settlement", label: "Settlement client" },
      { id: "sdk-user", label: "User client" },
    ],
  },
  {
    id: "api",
    group: "Reference",
    title: "REST API",
    shortDesc: "Live Neon Function endpoints, receipt payloads, and fail-closed error codes.",
    toc: [
      { id: "api-base", label: "Live base URL" },
      { id: "api-endpoints", label: "Endpoints" },
      { id: "api-errors", label: "Error codes" },
    ],
  },
  {
    id: "proofs",
    group: "Cryptography",
    title: "PQC & Groth16 ZK Proofs",
    shortDesc: "Hybrid Ed25519 + ML-DSA-65 attestations and real Circom 2.2.2 BN254 Groth16 verification.",
    toc: [
      { id: "pqc-attestor", label: "ML-DSA-65 attestations" },
      { id: "zk-seat", label: "BN254 Groth16 seat proof" },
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

export function DocsPage({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate: (to: string) => void;
}) {
  const [query, setQuery] = useState("");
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
          <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-ghost">
            Try /@studio
          </Link>
          <Link to="/app/studio" onNavigate={onNavigate} className="gr-btn-copper">
            Open Studio
          </Link>
        </div>
      </header>

      <div className="gd-layout">
        <aside className="gd-sidebar" aria-label="Documentation navigation">
          {groups.map(([group, items]) => (
            <div key={group} className="gd-nav-group">
              <div className="gd-nav-group-title">{group}</div>
              {items.map((item) => (
                <Link
                  key={item.id}
                  to={item.id === "overview" ? "/docs" : `/docs/${item.id}`}
                  onNavigate={onNavigate}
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
              <div className="gd-callout" id="core-invariant">
                <strong>Core invariant: Paid is not granted.</strong> A buyer&rsquo;s 10 test USDC
                payment settles on Stellar Testnet via Circle CCTP V2 into a unique invoice{" "}
                <code>M</code>-address. The receipt stays <em>Paid · awaiting approval</em> until
                the studio explicitly approves and Axelar GMP activates the 30-day pass on Avalanche
                Fuji.
              </div>
              <p className="gd-p">
                Grantis is a testnet-only prototype for Stellar Hacks: Full Orbit. It binds payment
                settlement and access fulfillment to one order ID and one reopenable public receipt
                link — so buyers never wonder whether to pay twice, and studios recover stalled
                orders without duplicate grants.
              </p>
              <h2 className="gd-h2" id="quick-links">Quick links</h2>
              <div className="gd-cards">
                <Link to="/docs/quickstart" onNavigate={onNavigate} className="gd-card">
                  <h3>Quickstart</h3>
                  <p>Clone, run the full 29-test suite, or hit the live Neon Function API.</p>
                </Link>
                <Link to="/docs/sdk" onNavigate={onNavigate} className="gd-card">
                  <h3>@grantis-stellar/sdk</h3>
                  <p>Merchant, settlement (PQC + fail-closed), and user (ZK + receipts) clients.</p>
                </Link>
                <Link to="/docs/architecture" onNavigate={onNavigate} className="gd-card">
                  <h3>Route Map &amp; UI Graph</h3>
                  <p>Node-and-edge diagram of every route, happy path, and failure recovery path.</p>
                </Link>
                <Link to="/docs/proofs" onNavigate={onNavigate} className="gd-card">
                  <h3>PQC &amp; Groth16 ZK</h3>
                  <p>Native Soroban Protocol 30 ML-DSA-65 and real Circom 2.2.2 BN254 proofs.</p>
                </Link>
              </div>
            </>
          )}

          {current.id === "quickstart" && (
            <>
              <h2 className="gd-h2" id="install">Install &amp; run locally</h2>
              <CodeBlock
                label="shell"
                code={`pnpm install\npnpm test:all       # protocol (14) + sdk (1) + api (8) + workers (6) + web build\npnpm --filter @grantis/web dev`}
              />
              <h2 className="gd-h2" id="env-vars">Environment variables</h2>
              <p className="gd-p">
                The web client reads two public Vite variables at build time. When{" "}
                <code>VITE_API_BASE_URL</code> is set, <code>/r/:orderId</code> fetches live orders
                from the Neon Function API before falling back to local demo orders.
              </p>
              <CodeBlock
                label=".env.local"
                code={`VITE_API_BASE_URL=https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech\nVITE_PRIVY_APP_ID=cmy5tvx5d01e00gkt11uvi5ju`}
              />
            </>
          )}

          {current.id === "architecture" && (
            <>
              <h2 className="gd-h2" id="route-map">Route map &amp; happy / failure paths</h2>
              <p className="gd-p">
                Every navigation element uses native <code>&lt;a href&gt;</code> links via{" "}
                <code>Link</code>, with History API Back/Forward controls, clickable breadcrumbs,
                and a real Workspace dropdown switcher in <code>AppHeader.tsx</code>.
              </p>
              <div className="gd-diagram-box">
                <img src="/route-map.svg" alt="Grantis Route Map and Happy/Failure Paths" />
              </div>

              <h2 className="gd-h2" id="ui-graph">UI component &amp; state node-edge graph</h2>
              <p className="gd-p">
                Directed graph showing how <code>App.tsx</code>, <code>router.ts</code>,{" "}
                <code>AppHeader.tsx</code>, wallet bridges, Neon API, and local demo storage wire
                together.
              </p>
              <div className="gd-diagram-box">
                <img src="/ui-graph.svg" alt="Grantis UI Component Node-Edge Graph" />
              </div>
            </>
          )}

          {current.id === "paths" && (
            <>
              <h2 className="gd-h2" id="happy-paths">Happy paths (29/29 tests passing)</h2>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Flow</th>
                      <th>Verified evidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="gd-mono">H1</td>
                      <td>Cross-chain checkout (Fuji / Sepolia / Base Sepolia → Stellar)</td>
                      <td>10 USDC (6dp) → exact 10.0000000 USDC (7dp) via CctpForwarder unique M-address</td>
                    </tr>
                    <tr>
                      <td className="gd-mono">H2</td>
                      <td>Explicit studio approval → Axelar GMP → Fuji pass</td>
                      <td>Active +30d (2,592,000s); receipt moves from Paid awaiting approval → Access active</td>
                    </tr>
                    <tr>
                      <td className="gd-mono">H3</td>
                      <td>Live receipt lookup</td>
                      <td><code>/r/ord_1f1363869171</code> calls <code>GET /v1/orders/:id</code> on Neon API</td>
                    </tr>
                    <tr>
                      <td className="gd-mono">H4</td>
                      <td>Post-quantum receipt attestation</td>
                      <td>@noble ML-DSA-65 + Ed25519 verified on Soroban tx <code>9ea2ffe9…ec1eb</code></td>
                    </tr>
                    <tr>
                      <td className="gd-mono">H5</td>
                      <td>Real Groth16 BN254 ZK eligibility</td>
                      <td>Circom 2.2.2 + snarkjs proof verified on Soroban tx <code>f76bb22a…91f4</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h2 className="gd-h2" id="failure-paths">Failure &amp; recovery paths (fail-closed)</h2>
              <div className="gd-callout danger">
                <strong>Never fake success on error:</strong> Access reads return{" "}
                <code>HTTP 503 access_unavailable</code> when Fuji RPC fails — never{" "}
                <code>active: false</code>.
              </div>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Failure scenario</th>
                      <th>Enforced guard</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="gd-mono">F1</td>
                      <td>Approval attempted before payment settles</td>
                      <td>Blocked by API; receipt stays <em>Paid · awaiting approval</em></td>
                    </tr>
                    <tr>
                      <td className="gd-mono">F2</td>
                      <td>Avalanche Fuji RPC outage</td>
                      <td><code>GET /v1/access/:wallet</code> returns <code>HTTP 503</code></td>
                    </tr>
                    <tr>
                      <td className="gd-mono">F3</td>
                      <td>Iris/SAC amount mismatch or missed deadline</td>
                      <td>Worker routes to <code>in_review</code>; <code>pnpm recover:order</code> resumes without double charge</td>
                    </tr>
                    <tr>
                      <td className="gd-mono">F4</td>
                      <td>V4 daily instructor cap exceeded (sale #11)</td>
                      <td>Postgres <code>SELECT FOR UPDATE</code> blocks #11 → <code>manual_approval</code></td>
                    </tr>
                    <tr>
                      <td className="gd-mono">F5</td>
                      <td>ZK replay / tampered root / tampered PQC sig</td>
                      <td>Reverts: <code>Error(Contract, #4)</code>, <code>Error(Contract, #3)</code>, <code>Crypto, InvalidInput</code></td>
                    </tr>
                    <tr>
                      <td className="gd-mono">F6</td>
                      <td>Declined Freighter connect on <code>/connect</code></td>
                      <td>Awaits connect promise; stays on <code>/connect</code> with error toast</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          {current.id === "contracts" && (
            <>
              <h2 className="gd-h2" id="active-deployments">Active testnet deployments</h2>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>Contract</th>
                      <th>Network</th>
                      <th>Address / Contract ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>PaidGrantedPass (v2)</td>
                      <td>Avalanche Fuji</td>
                      <td className="gd-mono">0x580347826406e936213645e79E71434EF7C0593e</td>
                    </tr>
                    <tr>
                      <td>PaidGrantedRouter (v2)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD</td>
                    </tr>
                    <tr>
                      <td>GrantisPqAttestor (ML-DSA-65)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB</td>
                    </tr>
                    <tr>
                      <td>GrantisSponsoredSeatZk (Groth16)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">CCTS7WHONUCALO4LAWPFJJPXTK5QUQYZD3FH2PPA3DBMNHMMIGKQ53LG</td>
                    </tr>
                    <tr>
                      <td>GrantisPayoutPolicy (V4)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ</td>
                    </tr>
                    <tr>
                      <td>GrantisWorkshopEscrow (V5)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG</td>
                    </tr>
                    <tr>
                      <td>GrantisSponsoredSeat (V6)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO</td>
                    </tr>
                    <tr>
                      <td>GrantisSponsoredCohort (V7)</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY</td>
                    </tr>
                    <tr>
                      <td>GrantisHandleRegistry</td>
                      <td>Stellar Testnet</td>
                      <td className="gd-mono">CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <h2 className="gd-h2" id="archived-v1">Archived v1 (frozen)</h2>
              <p className="gd-p">
                v1 contracts remain on-chain for audit history only: Fuji{" "}
                <code className="gd-mono">0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389</code> and
                Stellar{" "}
                <code className="gd-mono">CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD</code>.
              </p>
            </>
          )}

          {current.id === "sdk" && (
            <>
              <div className="gd-callout" id="sdk-install">
                <strong>Published on npm:</strong> Install{" "}
                <code>@grantis-stellar/sdk@0.1.0</code> directly from npm (depends on{" "}
                <code>@grantis-stellar/protocol@0.1.0</code>). Subpath exports:{" "}
                <code>.</code>, <code>./merchant</code>, <code>./settlement</code>, and{" "}
                <code>./user</code>.
              </div>
              <CodeBlock
                label="install"
                code={`npm install @grantis-stellar/sdk\n# or\npnpm add @grantis-stellar/sdk`}
              />
              <CodeBlock
                label="quickstart.ts (verified live against Neon API + Fuji RPC)"
                code={`import { createGrantisClient } from "@grantis-stellar/sdk";

const grantis = createGrantisClient({
  baseUrl: "https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech",
});

// 1. Live health & supported CCTP V2 routes (4 live_testnet routes)
const health = await grantis.user.getHealth();
const { routes } = await grantis.settlement.getSupportedRoutes();

// 2. Exact 6 <-> 7 decimal integer conversion (10 USDC)
const stellarUnits = grantis.settlement.toStellarUnits(10_000_000n); // 100000000n

// 3. Public two-track receipt lookup (no auth required)
const { order } = await grantis.user.getReceipt("ord_1f1363869171");

// 4. Verify hybrid Ed25519 + ML-DSA-65 (FIPS 204) attestation locally
const { attestation } = await grantis.settlement.getOrderAttestation("ord_1f1363869171");
const pqc = grantis.settlement.verifyAttestationLocal(attestation); // { valid: true, ... }`}
              />

              <h2 className="gd-h2" id="sdk-merchant">Merchant client (<code>@grantis-stellar/sdk/merchant</code>)</h2>
              <p className="gd-p">
                Pass <code>operatorToken</code> to <code>createGrantisClient()</code> for protected
                studio actions (approval challenge/submit, payout caps, standby offers, ZK cohort
                registration).
              </p>
              <CodeBlock
                label="merchant.ts"
                code={`const studio = await grantis.merchant.resolveHandle("@studio");
const { orders } = await grantis.merchant.listOrders({ grantStatus: "awaiting_approval" });

// Approve an order after payment settles (explicit operator action)
const challenge = await grantis.merchant.getApprovalChallenge(orderId);
await grantis.merchant.submitApprovalTx(orderId, stellarTxHash);

// Enforce daily spending caps & register sponsored ZK cohort roots
await grantis.merchant.createPayoutRule({ /* maxPerOrder, maxPerDay */ });
await grantis.merchant.registerZkCohort("cohort_winter_2026", merkleRootHex);`}
              />

              <h2 className="gd-h2" id="sdk-settlement">Settlement client (<code>@grantis-stellar/sdk/settlement</code>)</h2>
              <CodeBlock
                label="settlement.ts"
                code={`// Fail-closed access read on Avalanche Fuji
// Throws on HTTP 503 access_unavailable — never returns false on RPC error
const access = await grantis.settlement.verifyAccess("0x000000000000000000000000000000000000dead");
// -> { active: false, source: "avalanche-fuji-direct", checkedBlock: 63396775 }

// Verify receipt attestation locally or remotely
const { attestation } = await grantis.settlement.getOrderAttestation("ord_1f1363869171");
const verified = grantis.settlement.verifyAttestationLocal(attestation);
// -> { valid: true, ed25519Valid: true, mlDsa65Valid: true }`}
              />

              <h2 className="gd-h2" id="sdk-user">User client (<code>@grantis-stellar/sdk/user</code>)</h2>
              <CodeBlock
                label="user.ts"
                code={`// Create order & fetch reopenable receipt
const { order, receiptToken } = await grantis.user.createOrder({
  buyerFujiWallet: "0x...",
  merchantHandle: "@studio",
});
const receipt = await grantis.user.getReceipt(order.id, receiptToken);

// Failure path: missing order rejects with status 404
try {
  await grantis.user.getReceipt("does-not-exist");
} catch (err) {
  console.error(err.status); // 404
}

// Build & verify single-use sponsored-seat eligibility proof
const { proof } = grantis.user.buildEligibilityProof({
  cohortId: "cohort_01",
  secretHex,
  leafCommitments,
  leafIndex: 0,
});
const zkResult = await grantis.user.verifyEligibilityProof("cohort_01", proof);`}
              />
            </>
          )}

          {current.id === "api" && (
            <>
              <h2 className="gd-h2" id="api-base">Live Neon Function API</h2>
              <CodeBlock
                label="base url"
                code="https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech"
              />
              <h2 className="gd-h2" id="api-endpoints">Key endpoints</h2>
              <div className="gd-table-wrap">
                <table className="gd-table">
                  <thead>
                    <tr>
                      <th>Method</th>
                      <th>Path</th>
                      <th>Purpose</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/health</td><td>Liveness probe</td></tr>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/v1/routes</td><td>Supported CCTP V2 + Axelar routes (4 live)</td></tr>
                    <tr><td className="gd-mono">POST</td><td className="gd-mono">/v1/orders</td><td>Create order + unique M-address + receipt token</td></tr>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/v1/orders/:id</td><td>Public two-track receipt (no auth required)</td></tr>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/v1/access/:wallet</td><td>Live Fuji pass read (fail-closed HTTP 503)</td></tr>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/v1/members/:handle/resource</td><td>SIWE + active Fuji pass gated content</td></tr>
                    <tr><td className="gd-mono">GET</td><td className="gd-mono">/v1/orders/:id/attestation</td><td>Hybrid Ed25519 + ML-DSA-65 attestation</td></tr>
                    <tr><td className="gd-mono">POST</td><td className="gd-mono">/v1/zk/verify</td><td>Sponsored-seat eligibility proof verifier</td></tr>
                  </tbody>
                </table>
              </div>
              <CodeBlock
                label="curl (verified happy + failure responses)"
                code={`API="https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech"

# Happy: public two-track receipt (200)
curl -sS "$API/v1/orders/ord_1f1363869171"

# Happy: direct Fuji pass read (200, source: avalanche-fuji-direct)
curl -sS "$API/v1/access/0x000000000000000000000000000000000000dead"

# Failure: unknown order (404)
curl -i -sS "$API/v1/orders/does-not-exist"
# -> HTTP/2 404 {"error":"order_not_found"}`}
              />
              <h2 className="gd-h2" id="api-errors">Error codes</h2>
              <p className="gd-p">
                <code>404 order_not_found</code> when an order ID does not exist.{" "}
                <code>409</code> when attempting approval before payment settles.{" "}
                <code>503 access_unavailable</code> when Avalanche Fuji RPC cannot be verified.
              </p>
            </>
          )}

          {current.id === "proofs" && (
            <>
              <h2 className="gd-h2" id="pqc-attestor">Hybrid ML-DSA-65 + Ed25519 (Protocol 30)</h2>
              <p className="gd-p">
                <code>GrantisPqAttestor</code> (<code>CAEPHGAX…RFQNV5XB</code>) verifies real{" "}
                <code>@noble/post-quantum@0.8.1</code> ML-DSA-65 signatures cross-language on
                Soroban Protocol 30. Live proof for <code>ord_1f1363869171</code>:{" "}
                <a
                  href="https://stellar.expert/explorer/testnet/tx/9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb"
                  target="_blank"
                  rel="noreferrer"
                  className="gr-inline-link"
                >
                  tx 9ea2ffe9…ec1eb <ArrowSquareOutIcon size={12} aria-hidden="true" />
                </a>
                .
              </p>
              <h2 className="gd-h2" id="zk-seat">Real Circom 2.2.2 BN254 Groth16</h2>
              <p className="gd-p">
                <code>GrantisSponsoredSeatZk</code> (<code>CCTS7WHO…IGKQ53LG</code>) verifies real
                Poseidon Merkle inclusion + single-use nullifier proofs generated by Circom 2.2.2 and
                snarkjs (<code>2,162</code> R1CS constraints). Live proof:{" "}
                <a
                  href="https://stellar.expert/explorer/testnet/tx/f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4"
                  target="_blank"
                  rel="noreferrer"
                  className="gr-inline-link"
                >
                  tx f76bb22a…91f4 <ArrowSquareOutIcon size={12} aria-hidden="true" />
                </a>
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
