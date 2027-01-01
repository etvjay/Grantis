import { Asset, Horizon, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { inTurn, keypairSigner, sawLedger, type StellarSigner } from "./soroban.js";

const HORIZON = "https://horizon-testnet.stellar.org";
const FRIENDBOT = "https://friendbot.stellar.org";
/** Circle's test USDC on Stellar. The issuer is part of what makes it USDC, not just the name. */
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
/** A new test wallet starts with 10,000 XLM, so this never empties one. */
const MOST_XLM = 5_000;

export interface TestBalances {
  /** False if the wallet doesn't exist on testnet yet. */
  exists: boolean;
  /** Has this wallet added USDC? It must before it can receive any. */
  acceptsUsdc: boolean;
  usdc: string;
}

export async function getTestBalances(address: string): Promise<TestBalances> {
  const response = await fetch(`${HORIZON}/accounts/${address}`);
  if (response.status === 404) return { exists: false, acceptsUsdc: false, usdc: "0" };
  if (!response.ok) throw new Error(`Stellar testnet answered with HTTP ${response.status}.`);
  const { balances } = (await response.json()) as {
    balances: { balance: string; asset_code?: string; asset_issuer?: string }[];
  };
  const line = balances.find((b) => b.asset_code === USDC.code && b.asset_issuer === USDC.issuer);
  return { exists: true, acceptsUsdc: Boolean(line), usdc: line?.balance ?? "0" };
}

/**
 * Get a testnet wallet ready to buy or sell: create it, add USDC, and swap a little free test XLM
 * for test USDC. The signer approves at most one transaction. Pass "0" for a wallet that only
 * needs to receive, such as a studio's.
 */
export function fundTestWallet(signer: StellarSigner, usdc = "20"): Promise<TestBalances> {
  return inTurn(`${Networks.TESTNET} ${signer.address}`, () => fund(signer, usdc));
}

async function fund(signer: StellarSigner, usdc: string): Promise<TestBalances> {
  let now = await getTestBalances(signer.address);
  if (!now.exists) {
    const funded = await fetch(`${FRIENDBOT}/?addr=${signer.address}`);
    if (!funded.ok) throw new Error("Stellar's test faucet didn't answer. Try again in a minute.");
  }
  const missing = Number(usdc) - Number(now.usdc);
  if (now.acceptsUsdc && missing <= 0) return now;

  const server = new Horizon.Server(HORIZON);
  const builder = new TransactionBuilder(await server.loadAccount(signer.address), {
    fee: "10000",
    networkPassphrase: Networks.TESTNET,
  });
  if (!now.acceptsUsdc) builder.addOperation(Operation.changeTrust({ asset: USDC }));
  if (missing > 0) {
    const amount = missing.toFixed(7);
    const { records } = await server.strictReceivePaths([Asset.native()], USDC, amount).call();
    // A price only holds for the route it was quoted on. Going straight from XLM to USDC is rarely the
    // cheapest, but it is the deepest, and the XLM is free. The margin covers prices moving meanwhile.
    const direct = records.filter((r) => r.path.length === 0).map((r) => Number(r.source_amount));
    const cost = Math.min(...direct) * 1.5;
    if (!(cost <= MOST_XLM)) {
      throw new Error("Test USDC is scarce right now. Get some at https://faucet.circle.com instead.");
    }
    builder.addOperation(
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: cost.toFixed(7),
        destination: signer.address,
        destAsset: USDC,
        destAmount: amount,
      }),
    );
  }
  const signed = await signer.signTransaction(builder.setTimeout(180).build().toXDR(), Networks.TESTNET);
  const { ledger } = await server.submitTransaction(TransactionBuilder.fromXDR(signed, Networks.TESTNET));
  sawLedger(Networks.TESTNET, ledger);
  now = await getTestBalances(signer.address);
  return now;
}

/** A brand-new testnet wallet, funded and ready to sign. Worth nothing, so fine to throw away. */
export async function createTestWallet(usdc = "20"): Promise<StellarSigner & { secret: string }> {
  const secret = Keypair.random().secret();
  const signer = keypairSigner(secret);
  await fundTestWallet(signer, usdc);
  return { ...signer, secret };
}
