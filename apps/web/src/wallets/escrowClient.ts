import {
  ESCROW_CONTRACT_ID,
  TESTNET_USDC_CONTRACT_ID,
  TransactionPendingError,
  createCrossChainEscrowClient,
  createEscrowClient,
  createNamesClient,
  keypairSigner,
  type StellarSigner,
} from "@grantis-stellar/sdk/escrow";
import { signStellarTransactionXdr } from "./freighterWallet";
import { testWalletSecret } from "./testWallet";

export { ESCROW_CONTRACT_ID, TESTNET_USDC_CONTRACT_ID as STELLAR_USDC_SAC };

export type EscrowStatus = "escrowed" | "approved" | "refunded";

export interface EscrowOrderView {
  orderKeyHex: string;
  status: EscrowStatus;
  payer: string;
  beneficiary: string;
  studio: string;
  token: string;
  amountUnits: bigint;
  openedAt: number;
  approvalDeadline: number;
  resolvedAt: number;
}

export interface EscrowOrderTxHashes {
  openTxHash?: string;
  approvalTxHash?: string;
  refundTxHash?: string;
}

type Sign = StellarSigner["signTransaction"];
let emailWallet: { address: string; sign: Sign } | null = null;

/** A wallet made by an email sign-in can only be reached through the service that made it. */
export function setEmailSigner(wallet: { address: string; sign: Sign } | null) {
  emailWallet = wallet;
}

/** Signs with whichever Stellar wallet has this address. An extension asks the visitor each time. */
export function browserWalletSigner(address: string): StellarSigner {
  const secret = testWalletSecret(address);
  if (secret) return keypairSigner(secret);
  if (emailWallet?.address === address) return { address, signTransaction: emailWallet.sign };
  return {
    address,
    signTransaction: async (xdr) => (await signStellarTransactionXdr(xdr, address)).signedTxXdr,
  };
}

/** Reading needs no wallet. */
export const escrow = createEscrowClient();
export const crossChainEscrow = createCrossChainEscrowClient();
export const names = createNamesClient();
export const namesSignedBy = (address: string) => createNamesClient({ signer: browserWalletSigner(address) });

const signedBy = (address: string) => createEscrowClient({ signer: browserWalletSigner(address) });
export const crossChainSignedBy = (address: string) =>
  createCrossChainEscrowClient({ signer: browserWalletSigner(address) });

export function newOrderKeyHex(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}

export { TransactionPendingError as StellarTxConfirmationTimeoutError };

export async function openEscrowOrder(p: {
  buyer: string;
  studio: string;
  orderKeyHex: string;
  /** Wallet that gets the pass, when it isn't the one paying. */
  passFor?: string;
  onSubmitted?: (txHash: string) => void;
}) {
  const { txHash } = await signedBy(p.buyer).pay({
    studio: p.studio,
    amount: "10",
    orderKey: p.orderKeyHex,
    passFor: p.passFor,
    onSubmitted: p.onSubmitted,
  });
  return { orderKeyHex: p.orderKeyHex, txHash };
}

export const approveEscrowOrder = async (orderKeyHex: string, caller: string) =>
  (await signedBy(caller).approve(orderKeyHex)).txHash;

export const declineEscrowOrder = async (orderKeyHex: string, caller: string) =>
  (await signedBy(caller).decline(orderKeyHex)).txHash;

export const refundExpiredEscrowOrder = async (orderKeyHex: string, caller: string) =>
  (await signedBy(caller).refundExpired(orderKeyHex)).txHash;

export async function getEscrowOrder(orderKeyHex: string): Promise<EscrowOrderView | null> {
  const o = await escrow.getOrder(orderKeyHex);
  if (!o) return null;
  return {
    orderKeyHex,
    status: o.status === "held" ? "escrowed" : o.status,
    payer: o.payer,
    beneficiary: o.beneficiary,
    studio: o.studio,
    token: o.token,
    amountUnits: o.amount,
    openedAt: o.openedAt,
    approvalDeadline: o.deadline,
    resolvedAt: o.resolvedAt,
  };
}

export const getEscrowPass = (wallet: string) => escrow.getPass(wallet);

export async function getEscrowOrderTxHashes(orderKeyHex: string): Promise<EscrowOrderTxHashes> {
  if (!/^[0-9a-f]{64}$/.test(orderKeyHex)) return {};
  const { pay, approve, refund } = await escrow.getTransactions(orderKeyHex);
  return { openTxHash: pay, approvalTxHash: approve, refundTxHash: refund };
}
