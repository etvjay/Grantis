export const APPROVED_RECEIPT_PATH =
  "/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e";
export const DECLINED_RECEIPT_PATH =
  "/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6";

const TX = "https://stellar.expert/explorer/testnet/tx/";
export const APPROVED_PAY_URL = `${TX}fa7a9fbe9b676d1bf9d349056997df344df2b7888981d01b4a53bffd7821b073`;
export const APPROVED_TX_URL = `${TX}8f37015e9ad8c8f2c6f0fe43a772b6900e3c6b22a9078e67e6f79aa53c97ff4a`;
export const DECLINED_PAY_URL = `${TX}9edb5a554589ebd2ebb47d4b14d0f180ea393a3e7354152a0b777a617e74881c`;
export const DECLINED_REFUND_URL = `${TX}2a6dcbee7b5314a14f3f2ef27ecfb68f16becdc4619176a77a49b1d140ed28cc`;

export const GITHUB_REPO_URL = "https://github.com/etvjay/Grantis";
export const ESCROW_ROUTER_URL =
  "https://stellar.expert/explorer/testnet/contract/CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6";
export const STELLAR_ROUTER_URL =
  "https://stellar.expert/explorer/testnet/contract/CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO";
export const FUJI_RECEIVER_URL =
  "https://testnet.snowtrace.io/address/0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5";
export const BASE_RECEIVER_URL =
  "https://sepolia.basescan.org/address/0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc";
export const SEPOLIA_RECEIVER_URL =
  "https://sepolia.etherscan.io/address/0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4";

/** The two orders replayed on this page. Both are real and settled on Stellar testnet. */
export const ORDERS = {
  approved: {
    name: "Approved order",
    receipt: APPROVED_RECEIPT_PATH,
    steps: [
      {
        title: "The buyer paid",
        body: "10 USDC went into the Stellar escrow contract. The pass stayed locked.",
        link: "Payment transaction",
        href: APPROVED_PAY_URL,
      },
      {
        title: "The studio approved",
        body: "One transaction paid the studio 10 USDC and started a 30-day pass.",
        link: "Approval transaction",
        href: APPROVED_TX_URL,
      },
    ],
  },
  declined: {
    name: "Declined order",
    receipt: DECLINED_RECEIPT_PATH,
    steps: [
      {
        title: "The buyer paid",
        body: "10 USDC went into the same escrow contract for a second order.",
        link: "Payment transaction",
        href: DECLINED_PAY_URL,
      },
      {
        title: "The studio declined",
        body: "The full 10 USDC went back to the buyer. No pass was issued.",
        link: "Refund transaction",
        href: DECLINED_REFUND_URL,
      },
    ],
  },
} as const;

export const PROBLEMS = [
  { title: "The last seat sells twice.", body: "Two people pay before anyone checks." },
  {
    title: "The buyer is left guessing.",
    body: "One green tick doesn’t say whether the money landed or the door is open.",
  },
  { title: "The refund is a favor.", body: "Someone has to notice, agree and send it by hand." },
] as const;

export const ENDINGS = [
  {
    id: "approved",
    tab: "Approved",
    body: "The studio is paid 10 USDC and a 30-day pass starts, in one transaction.",
    money: "Paid to the studio",
    access: "30-day pass active",
  },
  {
    id: "declined",
    tab: "Declined",
    body: "The full 10 USDC returns to the buyer and no pass is issued.",
    money: "Back with the buyer",
    access: "No pass issued",
  },
  {
    id: "expired",
    tab: "No answer",
    body: "The studio has 24 hours. After that, anyone can send the refund back to the buyer.",
    money: "Refundable after 24 hours",
    access: "No pass issued",
  },
] as const;

export const PROOF_ROWS = [
  {
    order: "Approved order",
    event: "Payment",
    detail: "10 USDC locked in escrow while waiting for the studio.",
    link: "View payment",
    href: APPROVED_PAY_URL,
  },
  {
    order: "Approved order",
    event: "Approval",
    detail: "10 USDC paid to the studio and a 30-day pass started.",
    link: "View approval",
    href: APPROVED_TX_URL,
  },
  {
    order: "Declined order",
    event: "Payment",
    detail: "10 USDC locked in escrow for a second test order.",
    link: "View payment",
    href: DECLINED_PAY_URL,
  },
  {
    order: "Declined order",
    event: "Refund",
    detail: "Full 10 USDC returned to the buyer and no pass granted.",
    link: "View refund",
    href: DECLINED_REFUND_URL,
  },
] as const;

export const STATUS = [
  {
    state: "Working on Stellar testnet",
    body: "Pay, hold, approve, decline, timeout refund and public receipt.",
  },
  {
    state: "In beta",
    body: "Paying from Base, Avalanche or Ethereum testnets. These are completed by hand and don’t refund automatically.",
  },
  { state: "Not done", body: "Mainnet and a security audit." },
] as const;

export const FAQ_ITEMS = [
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
    a: "Yes. Every order has a public receipt link showing payment status, approval status, a QR code and the pass expiry date. The receipt link can’t open gated content by itself.",
  },
  {
    q: "Is this using real money?",
    a: "No. This is a testnet-only prototype for Stellar Hacks: Full Orbit, using test USDC on test networks. No mainnet service or security audit is claimed.",
  },
] as const;
