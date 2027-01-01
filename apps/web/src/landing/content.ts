export const APPROVED_RECEIPT_PATH = "/r/NCYWFGDS";
export const DECLINED_RECEIPT_PATH = "/r/P3HQAF74";

const TX = "https://stellar.expert/explorer/testnet/tx/";
export const APPROVED_PAY_URL = `${TX}df83520039ae89ba192043cdec40eec23fc5224d21551526dee83e711caa38e2`;
export const APPROVED_TX_URL = `${TX}0cee746b1a54cd67f79d796951ae9f64900ff2bbcc821011dd75e35c28a88cda`;
export const ENTRY_TX_URL = `${TX}5d8f706c8bad157ba61cb29a01e933c16acd5b17dc57e9b6498d533e269a8026`;
export const DECLINED_PAY_URL = `${TX}75318b7087c4c4451ba6bf2ad847843f8738e931e5aefd1a191a56d09727df59`;
export const DECLINED_REFUND_URL = `${TX}ac8006bdec5aae3e74f2b0d9d39e6286cc5e245edcf385dbaf448701b00e64b8`;

export const GITHUB_REPO_URL = "https://github.com/etvjay/Grantis";
export const STUDIO_CONTRACT_URL =
  "https://stellar.expert/explorer/testnet/contract/CD2DWMOJE7TRJZ6UUEIUX4O425H7EHUBL7QMBEVDJTMOAOXB65WT3FFO";
/** Luma explains in its own help pages why crypto tickets can't be approved there. */
export const LUMA_URL = "https://help.luma.com/p/crypto-payments";

/** The orders replayed on this page. All are real, on public test networks, at our example studio. */
export const ORDERS = {
  approved: {
    name: "Approved order",
    receipt: APPROVED_RECEIPT_PATH,
    steps: [
      {
        title: "The buyer paid",
        body: "10 USDC went into the contract on Stellar. The pass stayed locked.",
        link: "Payment transaction",
        href: APPROVED_PAY_URL,
      },
      {
        title: "The studio said yes",
        body: "One transaction paid the studio 7 USDC, paid its instructor 3 USDC and started a 30-day pass.",
        link: "Approval transaction",
        href: APPROVED_TX_URL,
      },
      {
        title: "They came in",
        body: "The instructor scanned the code on the buyer’s phone, and the door recorded one visit.",
        link: "Entry transaction",
        href: ENTRY_TX_URL,
      },
    ],
  },
  declined: {
    name: "Declined order",
    receipt: DECLINED_RECEIPT_PATH,
    steps: [
      {
        title: "The buyer paid",
        body: "10 USDC went into the same contract for another order.",
        link: "Payment transaction",
        href: DECLINED_PAY_URL,
      },
      {
        title: "The studio said no",
        body: "The full 10 USDC went back to the buyer. Nobody was let in and nobody was paid.",
        link: "Refund transaction",
        href: DECLINED_REFUND_URL,
      },
    ],
  },
  /** Paid on Base, declined on Stellar, refunded on Base. */
  crossChain: {
    name: "Paid from Base",
    receipt: "/r/P0ZB3BME",
    steps: [
      {
        title: "The buyer paid on Base",
        body: "10 USDC left a wallet on Base Sepolia and was held on Stellar.",
        link: "Payment on Base",
        href: "https://sepolia.basescan.org/tx/0xf52e80a5189e782fd49e837439fa802bb20244b15b5ba7bb10da51164cba99d8",
      },
      {
        title: "The money came back to Base",
        body: "The studio said no. The full amount returned to the same wallet on Base.",
        link: "Refund on Base",
        href: "https://sepolia.basescan.org/tx/0xc79bde457491d24b641e2d877dabfcaa7b4b003a5d19c9bcfa1509e3495d6db5",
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
    tab: "Yes",
    body: "The studio is paid, its instructors get their cut, and the pass starts. All in one transaction.",
    money: "Paid to the studio and its team",
    access: "Pass active",
  },
  {
    id: "declined",
    tab: "No",
    body: "Every cent goes back to the buyer, on the chain they paid from.",
    money: "Back with the buyer",
    access: "No pass issued",
  },
  {
    id: "expired",
    tab: "No answer",
    body: "The studio has 24 hours. After that, anyone can send the full amount back to the buyer.",
    money: "Refundable after 24 hours",
    access: "No pass issued",
  },
] as const;

/** The app, one side at a time. */
export const INSIDE = [
  {
    id: "studio",
    tab: "Run the studio",
    title: "See who’s waiting, what came in and who’s inside",
    body: "Create passes, set each instructor’s cut, let someone approve for you up to a daily limit, and download every payment.",
    image: "/app-studio.webp",
    alt: "A studio’s home screen: nine people waiting, 290 USDC in over 30 days, and a bar for each day",
    to: "/app/sample/studio",
    verb: "Walk around it",
  },
  {
    id: "orders",
    tab: "Say yes or no",
    title: "Know exactly who gets paid before you answer",
    body: "Each order shows who’s asking, how long you have, and how the money splits if you say yes.",
    image: "/app-orders.webp",
    alt: "The orders screen, with one order open and its split between the studio and its instructors",
    to: "/app/sample/studio/orders",
    verb: "Answer some orders",
  },
  {
    id: "pass",
    tab: "Hold a pass",
    title: "What you have, why you have it, and the code that opens the door",
    body: "One ID for all your wallets. The code changes every 20 seconds, so a screenshot is no use to anyone.",
    image: "/app-pass.webp",
    alt: "A buyer’s pass with its entry code, when it ends and why they have it",
    to: "/app/sample/me",
    verb: "See Maya’s passes",
  },
  {
    id: "door",
    tab: "Run the door",
    title: "Scan a phone and get a straight answer",
    body: "Let them in, already used, ended, not approved yet, or wrong studio. Any phone with a camera can do it.",
    image: "/app-door.webp",
    alt: "The door screen after scanning a good code, showing that Maya is in",
    to: "/app/sample/studio/door",
    verb: "Try the door",
  },
] as const;

export const PROOF_ROWS = [
  {
    order: "Approved order",
    event: "Payment",
    detail: "10 USDC held while the studio decides.",
    link: "View payment",
    href: APPROVED_PAY_URL,
  },
  {
    order: "Approved order",
    event: "Approval",
    detail: "7 USDC to the studio, 3 to its instructor, and a pass, in one transaction.",
    link: "View approval",
    href: APPROVED_TX_URL,
  },
  {
    order: "Approved order",
    event: "Entry",
    detail: "The code on the buyer’s phone, checked by the contract at the door.",
    link: "View entry",
    href: ENTRY_TX_URL,
  },
  {
    order: "Declined order",
    event: "Refund",
    detail: "The full 10 USDC returned to the buyer.",
    link: "View refund",
    href: DECLINED_REFUND_URL,
  },
  {
    order: "Paid from Base",
    event: "Payment",
    detail: "10 USDC left a wallet on Base and was held on Stellar.",
    link: "View payment",
    href: ORDERS.crossChain.steps[0].href,
  },
  {
    order: "Paid from Base",
    event: "Refund",
    detail: "The studio said no, and the money returned to that wallet on Base.",
    link: "View refund",
    href: ORDERS.crossChain.steps[1].href,
  },
] as const;

/** Why this isn't only escrow: one row per question, and who settles it. */
export const PLAIN_ESCROW = [
  {
    question: "Where does the money go?",
    plain: "Settled by the escrow",
    grantis: "Settled by one approval",
  },
  {
    question: "Who gets in?",
    plain: "Someone updates a list by hand",
    grantis: "Settled by the same approval",
  },
  {
    question: "Can the two disagree?",
    plain: "Yes. Paid but locked out, or refunded but still in",
    grantis: "No. They change in one transaction",
  },
] as const;

export const STATUS = [
  {
    state: "Working on test networks",
    body: "Studios, passes, teams and their cuts, classes that need enough people, sponsored places, buyer IDs, entry codes and the door.",
  },
  {
    state: "New",
    body: "All of that went live on January 1. Payments from Base have been tested end to end. Avalanche and Ethereum use the same code but haven’t had a full order yet.",
  },
  { state: "Not done", body: "Mainnet and a security audit." },
] as const;

export const FAQ_ITEMS = [
  {
    q: "Why doesn’t paying let me straight in?",
    a: "Because someone on the other side says yes first. Until then a contract holds your money, and the studio can’t touch it. If it’s a no, or there’s no answer in a day, you get it all back.",
  },
  {
    q: "Don’t other ticket sites do this?",
    a: "With cards, yes. With crypto, Luma turns approvals off, because a blockchain payment can’t be authorized now and captured later. Grantis holds the payment in a contract instead, so it can.",
  },
  {
    q: "What stops someone sharing a pass?",
    a: "The code comes from one device, changes every 20 seconds and works once. A screenshot is refused at the door.",
  },
  {
    q: "When does an instructor get paid?",
    a: "In the same transaction as the studio’s yes. The studio sets the cut on each pass, and can’t hold it back afterwards.",
  },
  {
    q: "What if I paid from Base, Avalanche or Ethereum?",
    a: "Your payment is held on Stellar like any other. If it has to go back, it goes to the same wallet on the same chain. You collect it with one transaction there.",
  },
  {
    q: "Is this using real money?",
    a: "No. This is a prototype on test networks, built for Stellar Hacks: Full Orbit. It hasn’t had a security audit.",
  },
] as const;
