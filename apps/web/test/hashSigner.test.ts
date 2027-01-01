import assert from "node:assert/strict";
import test from "node:test";
import { Account, Asset, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { signWithHash } from "../src/wallets/hashSigner.ts";

const me = Keypair.random();
const unsigned = new TransactionBuilder(new Account(me.publicKey(), "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
  .addOperation(Operation.payment({ destination: me.publicKey(), asset: Asset.native(), amount: "1" }))
  .setTimeout(0)
  .build()
  .toXDR();
// Stands in for the service that holds an email user's key: it is only ever given a hash.
const sign = (key: Keypair) => async (hash: string) => `0x${key.sign(Buffer.from(hash.slice(2), "hex")).toString("hex")}`;

test("a wallet that can only sign hashes produces a valid Stellar signature", async () => {
  const tx = TransactionBuilder.fromXDR(await signWithHash(unsigned, Networks.TESTNET, me.publicKey(), sign(me)), Networks.TESTNET);
  assert.equal(tx.signatures.length, 1);
  assert.equal(me.verify(tx.hash(), tx.signatures[0].signature()), true);
});

test("a signature from the wrong key, or that isn't one, never leaves the page", async () => {
  await assert.rejects(signWithHash(unsigned, Networks.TESTNET, me.publicKey(), sign(Keypair.random())), /[Ii]nvalid/);
  await assert.rejects(signWithHash(unsigned, Networks.TESTNET, me.publicKey(), async () => "0x1234"), /isn’t a signature/);
});
