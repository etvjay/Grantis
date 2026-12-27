/**
 * Grantis Unified Core Manifest.
 *
 * One mental model across every contract, service, SDK surface, and UI page:
 * "One link. One order. One proof."
 *
 * Every primitive listed here is live on testnet today (or explicitly archived as frozen v1).
 */

export type OrderLifecycleStageId = "identity" | "fund" | "settle" | "decide" | "grant";

export type CapabilityScope = "cross_chain_testnet" | "stellar_testnet" | "offchain_crypto";

export type CapabilityStatus = "live_testnet" | "live_enforced" | "env_gated" | "archived";

export interface LifecycleStageSpec {
  id: OrderLifecycleStageId;
  order: number;
  label: string;
  question: string;
  summary: string;
}

export interface GrantisContractEntry {
  id: string;
  name: string;
  plainLabel: string;
  stage: OrderLifecycleStageId;
  network: "avalanche-fuji" | "stellar-testnet";
  address: string;
  status: "live_testnet" | "archived";
  explorerUrl: string;
  proofDoc?: string;
}

export interface GrantisCapability {
  id: string;
  title: string;
  stage: OrderLifecycleStageId;
  scope: CapabilityScope;
  status: CapabilityStatus;
  summary: string;
  contractAddress?: string;
  honestScope: string;
}

export const GRANTIS_CORE_STORY = {
  brand: "Grantis",
  invariant: "Paid is not granted.",
  tagline: "One link. One order. One proof.",
  promise:
    "A buyer pays test USDC from any supported EVM chain. The studio receives exact native test USDC on Stellar. Access activates on Avalanche Fuji only after explicit studio approval.",
  receiptRule:
    "The receipt explains what happened and lets either side resume the original order without paying twice. It is never the access pass.",
  environmentLabel: "Testnet · no real funds",
} as const;

export const ORDER_LIFECYCLE_STAGES: readonly LifecycleStageSpec[] = [
  {
    id: "identity",
    order: 1,
    label: "Resolve",
    question: "Who is this studio?",
    summary:
      "A single @studio handle resolves on Stellar without exposing payout keys. Buyers can browse and inspect receipts with no wallet.",
  },
  {
    id: "fund",
    order: 2,
    label: "Fund",
    question: "Who funded this seat?",
    summary:
      "Standard buyers pay 10 test USDC on Fuji, Sepolia, or Base Sepolia. Separate Stellar-only sponsored seats combine student and sponsor shares.",
  },
  {
    id: "settle",
    order: 3,
    label: "Settle",
    question: "Did exact money arrive for this order?",
    summary:
      "Circle CCTP V2 settles exact 7-decimal native USDC into a unique invoice M-address on Stellar. Optional class escrow holds funds until minimum seats are met.",
  },
  {
    id: "decide",
    order: 4,
    label: "Decide",
    question: "May access activate, and who gets paid?",
    summary:
      "The studio explicitly approves or declines from one queue. Approved payouts enforce atomic split rules and daily caps; canceled seats refund each payer exactly.",
  },
  {
    id: "grant",
    order: 5,
    label: "Prove",
    question: "Can the buyer get in?",
    summary:
      "Axelar GMP activates a one-time 30-day pass on Avalanche Fuji. Access checks read the pass directly and fail closed (HTTP 503) on RPC failure.",
  },
] as const;

export const GRANTIS_DEPLOYMENTS: readonly GrantisContractEntry[] = [
  {
    id: "fuji-pass-v2",
    name: "PaidGrantedPass (v2)",
    plainLabel: "Active 30-day access pass",
    stage: "grant",
    network: "avalanche-fuji",
    address: "0x580347826406e936213645e79E71434EF7C0593e",
    status: "live_testnet",
    explorerUrl: "https://testnet.snowtrace.io/address/0x580347826406e936213645e79E71434EF7C0593e",
    proofDoc: "docs/v2-contract-deployments.md",
  },
  {
    id: "stellar-router-v2",
    name: "PaidGrantedRouter (v2)",
    plainLabel: "Cross-chain grant dispatcher",
    stage: "grant",
    network: "stellar-testnet",
    address: "CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD",
    status: "live_testnet",
    explorerUrl: "https://stellar.expert/explorer/testnet/contract/CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD",
    proofDoc: "docs/v2-contract-deployments.md",
  },
  {
    id: "handle-registry",
    name: "GrantisHandleRegistry",
    plainLabel: "Permissionless @handle directory",
    stage: "identity",
    network: "stellar-testnet",
    address: "CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ",
    status: "live_testnet",
    explorerUrl: "https://stellar.expert/explorer/testnet/contract/CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ",
    proofDoc: "docs/handle-registry-proof.md",
  },
  {
    id: "payout-policy",
    name: "GrantisPayoutPolicy",
    plainLabel: "Splits & daily payout caps",
    stage: "decide",
    network: "stellar-testnet",
    address: "CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ",
    status: "live_testnet",
    explorerUrl: "https://stellar.expert/explorer/testnet/contract/CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ",
    proofDoc: "docs/v2-contract-deployments.md",
  },
  {
    id: "workshop-escrow",
    name: "GrantisWorkshopEscrow",
    plainLabel: "Run-or-refund minimum-seat escrow",
    stage: "settle",
    network: "stellar-testnet",
    address: "CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG",
    status: "live_testnet",
    explorerUrl: "https://stellar.expert/explorer/testnet/contract/CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG",
    proofDoc: "docs/v2-contract-deployments.md",
  },
  {
    id: "sponsored-seat",
    name: "GrantisSponsoredSeat",
    plainLabel: "Single sponsored seat escrow",
    stage: "fund",
    network: "stellar-testnet",
    address: "CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO",
    status: "live_testnet",
    explorerUrl: "https://stellar.expert/explorer/testnet/contract/CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO",
    proofDoc: "docs/v6-live-testnet-proof.md",
  },
  {
    id: "sponsored-cohort",
    name: "GrantisSponsoredCohort",
    plainLabel: "Cohort sponsored seat pool",
    stage: "fund",
    network: "stellar-testnet",
    address: "CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY",
    status: "live_testnet",
    explorerUrl: "https://stellar.expert/explorer/testnet/contract/CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY",
    proofDoc: "docs/v7-v10-proofs.md",
  },
  {
    id: "pq-attestor",
    name: "GrantisPqAttestor",
    plainLabel: "Protocol 30 ML-DSA-65 + Ed25519 receipt attestor",
    stage: "grant",
    network: "stellar-testnet",
    address: "CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB",
    status: "live_testnet",
    explorerUrl: "https://stellar.expert/explorer/testnet/contract/CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB",
    proofDoc: "docs/STATE.md",
  },
  {
    id: "sponsored-seat-zk",
    name: "GrantisSponsoredSeatZk",
    plainLabel: "Native BN254 Groth16 ZK eligibility & nullifier verifier",
    stage: "fund",
    network: "stellar-testnet",
    address: "CCTS7WHONUCALO4LAWPFJJPXTK5QUQYZD3FH2PPA3DBMNHMMIGKQ53LG",
    status: "live_testnet",
    explorerUrl: "https://stellar.expert/explorer/testnet/contract/CCTS7WHONUCALO4LAWPFJJPXTK5QUQYZD3FH2PPA3DBMNHMMIGKQ53LG",
    proofDoc: "docs/STATE.md",
  },
  {
    id: "fuji-pass-v1",
    name: "PaidGrantedPass (v1 archive)",
    plainLabel: "Frozen historical v1 pass",
    stage: "grant",
    network: "avalanche-fuji",
    address: "0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389",
    status: "archived",
    explorerUrl: "https://testnet.snowtrace.io/address/0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389",
    proofDoc: "docs/live-testnet-proof.md",
  },
  {
    id: "stellar-router-v1",
    name: "PaidGrantedRouter (v1 archive)",
    plainLabel: "Frozen historical v1 router",
    stage: "grant",
    network: "stellar-testnet",
    address: "CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD",
    status: "archived",
    explorerUrl: "https://stellar.expert/explorer/testnet/contract/CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD",
    proofDoc: "docs/live-testnet-proof.md",
  },
] as const;

export const GRANTIS_SHARED_CONFIG = {
  v2RouteHash: "0xdd8fb8d6fb7a8ec035bea649d36c35387eee85072834c014d7961b01c756ca3a",
  v1RouteHash: "0xbbeef3e9c69438532cb7fbf05979ad885a6f5f9d77e2f9e6199e49cd917d35c5",
  studioPayoutAccount: "GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR",
  pilotPayoutAccount: "GDDIRLAED22NWKI5GUCWTXF6NR4OUTCGI7Q2JVG2WW56HVXFFDHMF3V5",
  stellarUsdcSac: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  fujiRpcUrl: "https://api.avax-test.network/ext/bc/C/rpc",
  stellarRpcUrl: "https://soroban-testnet.stellar.org",
  stellarHorizonUrl: "https://horizon-testnet.stellar.org",
  circleIrisSandboxUrl: "https://iris-api-sandbox.circle.com",
} as const;

export const GRANTIS_CAPABILITIES: readonly GrantisCapability[] = [
  {
    id: "handle-identity",
    title: "Studio handles",
    stage: "identity",
    scope: "stellar_testnet",
    status: "live_testnet",
    contractAddress: "CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ",
    summary: "Claim and resolve @studio on-chain with zero operator token.",
    honestScope: "Live on Stellar Testnet via GrantisHandleRegistry.",
  },
  {
    id: "cross-chain-checkout",
    title: "Multi-chain USDC checkout",
    stage: "fund",
    scope: "cross_chain_testnet",
    status: "live_testnet",
    summary: "Pay exact 10 test USDC from Avalanche Fuji, Ethereum Sepolia, or Base Sepolia into Stellar Testnet.",
    honestScope: "All 3 EVM testnet routes are proven live through Circle CCTP V2 into Stellar native USDC.",
  },
  {
    id: "sponsored-escrow",
    title: "Sponsored seats & cohorts",
    stage: "fund",
    scope: "stellar_testnet",
    status: "live_testnet",
    contractAddress: "CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO",
    summary: "Two-payer seat escrow (student + sponsor) that refunds each payer exactly and restores sponsor budget on cancel.",
    honestScope: "Stellar Testnet only. Not bridged back to Avalanche Fuji.",
  },
  {
    id: "workshop-escrow",
    title: "Run-or-refund escrow",
    stage: "settle",
    scope: "stellar_testnet",
    status: "live_testnet",
    contractAddress: "CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG",
    summary: "Hold deposits until cutoff; release only if minimum funded seats are met, otherwise refund every payer.",
    honestScope: "Live Soroban contract on Stellar Testnet.",
  },
  {
    id: "split-payout-policy",
    title: "Split payouts & daily caps",
    stage: "decide",
    scope: "stellar_testnet",
    status: "live_testnet",
    contractAddress: "CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ",
    summary: "Split revenue between instructor and studio under strict per-order and daily caps with revocation.",
    honestScope: "Live on Stellar Testnet and atomically mirrored in Neon Postgres.",
  },
  {
    id: "axelar-pass-grant",
    title: "One-time 30-day pass grant",
    stage: "grant",
    scope: "cross_chain_testnet",
    status: "live_testnet",
    contractAddress: "0x580347826406e936213645e79E71434EF7C0593e",
    summary: "Explicit studio approval sends Axelar GMP to Fuji PaidGrantedPass (v2) and fails closed on RPC outages.",
    honestScope: "Source verified exact_match on Sourcify (not an external security audit).",
  },
  {
    id: "privy-onboarding",
    title: "Privy embedded wallets",
    stage: "identity",
    scope: "offchain_crypto",
    status: "env_gated",
    summary: "Email, Google, or passkey creates an embedded EVM wallet across Base Sepolia, Fuji, and Sepolia.",
    honestScope: "Real @privy-io/react-auth@3.54.0 provider mounted whenever VITE_PRIVY_APP_ID is configured.",
  },
  {
    id: "zk-sponsored-eligibility",
    title: "ZK sponsored-seat verifier",
    stage: "fund",
    scope: "stellar_testnet",
    status: "live_testnet",
    contractAddress: "CCTS7WHONUCALO4LAWPFJJPXTK5QUQYZD3FH2PPA3DBMNHMMIGKQ53LG",
    summary: "Native Soroban BN254 Groth16 pairing verifier with single-use 32-byte nullifier burn, paired with off-chain Merkle commitment checks.",
    honestScope: "Live on Stellar Testnet via GrantisSponsoredSeatZk (real Circom 2.2.2 Poseidon Merkle Groth16 proof, tx f76bb22a5bd70d8bfaf3ad73baaac6f9ddf275dc8ff88470e6031e5581bd91f4). Replay and tampered root both revert on-chain.",
  },
  {
    id: "pqc-receipt-attestation",
    title: "Hybrid PQC receipt attestations",
    stage: "grant",
    scope: "stellar_testnet",
    status: "live_testnet",
    contractAddress: "CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB",
    summary: "Ed25519 + ML-DSA-65 (FIPS 204) receipt signatures verified both off-chain and on-chain via Stellar Protocol 30 native host crypto.",
    honestScope: "Live on Stellar Testnet via GrantisPqAttestor (tx 9ea2ffe93c15844f28e635ea2a5ad95015b724b84d0e15571607e3caf3aec1eb). Verified cross-language from @noble/post-quantum@0.8.1.",
  },
] as const;

export function getActiveDeployments(): readonly GrantisContractEntry[] {
  return GRANTIS_DEPLOYMENTS.filter((d) => d.status === "live_testnet");
}

export function getArchivedDeployments(): readonly GrantisContractEntry[] {
  return GRANTIS_DEPLOYMENTS.filter((d) => d.status === "archived");
}

export function getCapabilitiesForStage(stage: OrderLifecycleStageId): readonly GrantisCapability[] {
  return GRANTIS_CAPABILITIES.filter((c) => c.stage === stage);
}

export function getDeploymentById(id: string): GrantisContractEntry | undefined {
  return GRANTIS_DEPLOYMENTS.find((d) => d.id === id);
}
