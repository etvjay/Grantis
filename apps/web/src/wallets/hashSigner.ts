import { TransactionBuilder } from "@stellar/stellar-sdk";

/**
 * Signs a Stellar transaction with a wallet that can only sign a hash, such as one made by an email
 * sign-in. `sign` takes the transaction's hash and returns an Ed25519 signature, both as 0x hex.
 */
export async function signWithHash(
  unsignedXdr: string,
  networkPassphrase: string,
  address: string,
  sign: (hash: `0x${string}`) => Promise<string>,
): Promise<string> {
  const tx = TransactionBuilder.fromXDR(unsignedXdr, networkPassphrase);
  const hash = Array.from(tx.hash(), (b) => b.toString(16).padStart(2, "0")).join("");
  const signature = (await sign(`0x${hash}`)).replace(/^0x/, "");
  if (!/^[0-9a-f]{128}$/i.test(signature)) throw new Error("The wallet returned something that isn’t a signature.");
  const bytes = (signature.match(/../g) as string[]).map((pair) => parseInt(pair, 16));
  // Throws if the signature doesn't belong to this address, so a bad one is never sent.
  tx.addSignature(address, btoa(String.fromCharCode(...bytes)));
  return tx.toXDR();
}
