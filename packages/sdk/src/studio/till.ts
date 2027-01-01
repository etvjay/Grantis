import { StrKey } from "@stellar/stellar-sdk";
import { concatHex, encodeAbiParameters, encodeFunctionData, keccak256, parseAbi, parseAbiParameters, toHex as textToHex } from "viem";
import { SOURCE_CHAINS, burnAmounts, type EvmCall, type Hex, type SourceChain } from "../escrow/circle.js";
import { toHex } from "../escrow/soroban.js";
import { STUDIO_CONTRACT_ID, TILLS } from "./address.js";

/** A payment from another chain that its buyer signs, and someone else sends. Safe to put in JSON. */
export interface SignedPayment {
  chain: SourceChain;
  /** Whose USDC it is. Any refund goes to this wallet. */
  buyer: Hex;
  /** What leaves the wallet, with the most Circle may charge, in six decimals. */
  amount: string;
  maxFee: string;
  finality: number;
  /** The studio contract it's for. */
  studio: string;
  passId: number;
  /** The version of the pass the buyer saw. */
  terms: number;
  /** A Stellar account to hold the pass. Null means the wallet that paid. */
  holder: string | null;
  /** Unix seconds. The signature is worthless after this. */
  validBefore: number;
  salt: Hex;
}

/** How long a wallet's signature is good for. Long enough to send, too short to forget about. */
const GOOD_FOR = 15 * 60;
const FINGERPRINT = keccak256(
  textToHex(
    "GrantisPayment(bytes32 studio,uint32 passId,uint32 terms,bytes32 holder,uint256 maxFee,uint32 finality,bytes32 salt)",
  ),
);
const TILL = parseAbi([
  "struct Payment { address buyer; uint256 amount; bytes32 studio; uint32 passId; uint32 terms; bytes32 holder; uint256 maxFee; uint32 finality; uint256 validBefore; bytes32 salt; }",
  "function pay(Payment p, bytes signature) returns (bytes32 nonce)",
]);

const studioWord = (id: string): Hex => `0x${toHex(StrKey.decodeContract(id))}`;
const holderWord = (holder: string | null): Hex =>
  holder ? `0x${toHex(StrKey.decodeEd25519PublicKey(holder))}` : `0x${"0".repeat(64)}`;

/** Names a payment. USDC takes each one once, so the same signature can't pay twice. */
export function paymentNonce(p: SignedPayment): Hex {
  return keccak256(
    encodeAbiParameters(
      parseAbiParameters("bytes32, bytes32, uint32, uint32, bytes32, uint256, uint32, bytes32"),
      [FINGERPRINT, studioWord(p.studio), p.passId, p.terms, holderWord(p.holder), BigInt(p.maxFee), p.finality, p.salt],
    ),
  );
}

/**
 * What the buyer's wallet signs, ready for `eth_signTypedData_v4`. It's an ordinary USDC
 * authorization, so the wallet can show who gets how much. Its nonce is a fingerprint of the pass,
 * who holds it, the studio and the fee, so nobody sending it can change those.
 */
export function paymentToSign(p: SignedPayment) {
  const { chainId, usdc, usdcName } = SOURCE_CHAINS[p.chain];
  return {
    domain: { name: usdcName, version: "2", chainId, verifyingContract: usdc },
    types: {
      EIP712Domain: [
        { name: "name", type: "string" },
        { name: "version", type: "string" },
        { name: "chainId", type: "uint256" },
        { name: "verifyingContract", type: "address" },
      ],
      ReceiveWithAuthorization: [
        { name: "from", type: "address" },
        { name: "to", type: "address" },
        { name: "value", type: "uint256" },
        { name: "validAfter", type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce", type: "bytes32" },
      ],
    },
    primaryType: "ReceiveWithAuthorization",
    message: {
      from: p.buyer,
      to: TILLS[p.chain],
      value: p.amount,
      validAfter: "0",
      validBefore: String(p.validBefore),
      nonce: paymentNonce(p),
    },
  } as const;
}

/** A payment for one pass, ready to sign. Keep it: sending the same one again can't charge twice. */
export function prepareSignedPayment(input: {
  chain: SourceChain;
  buyer: string;
  pass: { id: number; version: number; terms: { price: string } };
  holder?: string;
  speed?: "fast" | "standard";
  studio?: string;
  now?: number;
}): SignedPayment {
  const { chain, buyer, pass, holder, speed, studio = STUDIO_CONTRACT_ID, now = Math.floor(Date.now() / 1000) } = input;
  if (!/^0x[0-9a-fA-F]{40}$/.test(buyer)) throw new Error(`"${buyer}" is not an EVM address.`);
  if (holder && !StrKey.isValidEd25519PublicKey(holder)) {
    throw new Error("The pass can go to the wallet that pays, or to a Stellar account that starts with G.");
  }
  const { total, fee, finality } = burnAmounts(pass.terms.price, speed);
  return {
    chain,
    buyer: buyer as Hex,
    amount: String(total),
    maxFee: String(fee),
    finality,
    studio,
    passId: pass.id,
    terms: pass.version,
    holder: holder ?? null,
    validBefore: now + GOOD_FOR,
    salt: `0x${toHex(crypto.getRandomValues(new Uint8Array(32)))}`,
  };
}

/** The transaction that carries out a signed payment. Anyone can send it, and pays only the gas. */
export function sendSignedPayment(p: SignedPayment, signature: Hex): EvmCall {
  return {
    chainId: SOURCE_CHAINS[p.chain].chainId,
    to: TILLS[p.chain],
    data: encodeFunctionData({
      abi: TILL,
      args: [
        {
          buyer: p.buyer,
          amount: BigInt(p.amount),
          studio: studioWord(p.studio),
          passId: p.passId,
          terms: p.terms,
          holder: holderWord(p.holder),
          maxFee: BigInt(p.maxFee),
          finality: p.finality,
          validBefore: BigInt(p.validBefore),
          salt: p.salt,
        },
        concatHex([signature]),
      ],
    }),
  };
}
