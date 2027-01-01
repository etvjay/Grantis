import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  Networks,
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";

/** Anything that can sign a Stellar transaction: a browser wallet, a server key, a custody API. */
export interface StellarSigner {
  address: string;
  /** Takes an unsigned transaction and returns it signed, both as XDR. */
  signTransaction(unsignedXdr: string, networkPassphrase: string): Promise<string>;
}

/** Signs with a secret key. For servers, scripts and tests. Never ship a secret to a browser. */
export function keypairSigner(secret: string): StellarSigner {
  const keypair = Keypair.fromSecret(secret);
  return {
    address: keypair.publicKey(),
    async signTransaction(unsignedXdr, networkPassphrase) {
      const tx = TransactionBuilder.fromXDR(unsignedXdr, networkPassphrase);
      tx.sign(keypair);
      return tx.toXDR();
    },
  };
}

export interface EscrowClientOptions {
  /** Needed for anything that writes. Reading works without one. */
  signer?: StellarSigner;
  rpcUrl?: string;
  networkPassphrase?: string;
  /** Use your own deployment instead of the public testnet one. */
  contractId?: string;
}

/** The contract refused the call. `code` and `reason` match the tables in the docs. */
export class EscrowContractError extends Error {
  constructor(
    readonly code: number,
    readonly reason: string,
    message: string,
  ) {
    super(message);
    this.name = "EscrowContractError";
  }
}

/** The USDC token refused, for example because the wallet doesn't hold enough. */
export class UsdcError extends Error {
  constructor(
    readonly code: number,
    readonly reason: string,
    message: string,
  ) {
    super(message);
    this.name = "UsdcError";
  }
}

const USDC_ERRORS: ContractErrors = {
  6: ["AccountMissing", "This Stellar account doesn't exist yet. Fund it with XLM first."],
  10: ["InsufficientBalance", "This wallet doesn't hold enough USDC."],
  13: ["TrustlineMissing", "This wallet hasn't added USDC yet, so it can't hold or receive it."],
};

/**
 * The transaction was sent, but its result isn't known yet. Look `txHash` up before sending
 * anything again: a second payment would be a second order.
 */
export class TransactionPendingError extends Error {
  constructor(readonly txHash: string) {
    super(`Transaction ${txHash} was sent and is still confirming.`);
    this.name = "TransactionPendingError";
  }
}

export type ContractErrors = Readonly<Record<number, readonly [reason: string, message: string]>>;

export interface ContractEvent {
  name: string;
  txHash: string;
  topics: unknown[];
  data: Record<string, unknown>;
}

/** Orders stay open for 24 hours, about 17,280 ledgers. The margin covers slow ones. */
const LOOKBACK_LEDGERS = 18_000;

export const arg = {
  address: (value: string) => new Address(value).toScVal(),
  bytes: (hex: string) => nativeToScVal(fromHex(hex), { type: "bytes" }),
  i128: (value: bigint) => nativeToScVal(value, { type: "i128" }),
  u64: (value: bigint) => nativeToScVal(value, { type: "u64" }),
  u32: (value: number) => nativeToScVal(value, { type: "u32" }),
  string: (value: string) => nativeToScVal(value, { type: "string" }),
};

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex: string): Uint8Array {
  const body = hex.replace(/^0x/, "");
  if (body.length % 2 || /[^0-9a-f]/i.test(body)) throw new Error("Expected hex bytes.");
  return Uint8Array.from(body.match(/../g) ?? [], (pair) => parseInt(pair, 16));
}

/** Orders are named by 32 random or derived bytes, written as 64 hex characters. */
export function assertOrderKey(orderKey: string): string {
  if (!/^[0-9a-f]{64}$/.test(orderKey)) {
    throw new Error("An order key is 64 lowercase hex characters, without the esc_ or xesc_ prefix.");
  }
  return orderKey;
}

export function randomKey(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

/** "10" or "2.5" USDC as Stellar's seven-decimal units. Refuses anything it would have to round. */
export function usdcUnits(amount: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,7}))?$/.exec(amount.trim());
  if (!match) throw new Error(`"${amount}" is not a USDC amount, such as "10" or "2.5".`);
  return BigInt(match[1] + (match[2] ?? "").padEnd(7, "0"));
}

export class SorobanContract {
  readonly id: string;
  readonly passphrase: string;
  private readonly server: rpc.Server;
  private readonly signer?: StellarSigner;

  constructor(
    options: EscrowClientOptions,
    defaultId: string,
    private readonly errors: ContractErrors,
  ) {
    this.id = options.contractId ?? defaultId;
    this.passphrase = options.networkPassphrase ?? Networks.TESTNET;
    this.server = new rpc.Server(options.rpcUrl ?? "https://soroban-testnet.stellar.org");
    this.signer = options.signer;
  }

  /** Read-only: simulated, never signed, free. */
  async read(method: string, ...args: xdr.ScVal[]): Promise<unknown> {
    const nobody = new Account(Keypair.random().publicKey(), "0");
    const result = await this.server.simulateTransaction(this.build(nobody, method, args));
    if (rpc.Api.isSimulationError(result)) throw this.explain(result);
    return result.result ? scValToNative(result.result.retval) : null;
  }

  /** Simulates first, so a refusal shows up before the wallet opens or a fee is spent. */
  async write(
    method: string,
    args: xdr.ScVal[],
    onSubmitted?: (txHash: string) => void,
  ): Promise<{ txHash: string; value: unknown }> {
    const { signer, server } = this;
    if (!signer) throw new Error(`Pass a signer to the client to call ${method}.`);
    const unsigned = this.build(await server.getAccount(signer.address), method, args);
    const simulated = await server.simulateTransaction(unsigned);
    if (rpc.Api.isSimulationError(simulated)) throw this.explain(simulated);
    const ready = rpc.assembleTransaction(unsigned, simulated).build();

    const signed = await signer.signTransaction(ready.toXDR(), this.passphrase);
    const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signed, this.passphrase));
    if (sent.status === "ERROR") throw new Error("Stellar rejected the transaction.");
    onSubmitted?.(sent.hash);

    let done: rpc.Api.GetTransactionResponse;
    try {
      done = await server.pollTransaction(sent.hash, { attempts: 30 });
    } catch {
      throw new TransactionPendingError(sent.hash);
    }
    if (done.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
      throw new TransactionPendingError(sent.hash);
    }
    if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      throw new Error(`Transaction ${sent.hash} did not succeed (${done.status}).`);
    }
    return { txHash: sent.hash, value: done.returnValue ? scValToNative(done.returnValue) : null };
  }

  /** Recent events, oldest first. The network only keeps a short history, so save what you need. */
  async events(topics: (xdr.ScVal | "*")[][]): Promise<ContractEvent[]> {
    const { sequence } = await this.server.getLatestLedger();
    const filters: rpc.Api.EventFilter[] = [
      {
        type: "contract",
        contractIds: [this.id],
        topics: topics.map((row) => row.map((t) => (t === "*" ? t : t.toXDR("base64")))),
      },
    ];
    const found: ContractEvent[] = [];
    let page = await this.server.getEvents({
      startLedger: Math.max(1, sequence - LOOKBACK_LEDGERS),
      filters,
      limit: 100,
    });
    for (;;) {
      for (const event of page.events) {
        const [name, ...rest] = event.topic.map((t) => scValToNative(t));
        if (!event.txHash) continue;
        const data = scValToNative(event.value) as Record<string, unknown>;
        found.push({ name: String(name), txHash: event.txHash, topics: rest, data });
      }
      // One request only searches 10,000 ledgers, so an empty page doesn't mean there is no more.
      if (!page.cursor || cursorLedger(page.cursor) >= sequence) return found;
      page = await this.server.getEvents({ cursor: page.cursor, filters, limit: 100 });
    }
  }

  private build(source: Account, method: string, args: xdr.ScVal[]) {
    return new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: this.passphrase })
      .addOperation(new Contract(this.id).call(method, ...args))
      .setTimeout(180)
      .build();
  }

  private explain(failure: rpc.Api.SimulateTransactionErrorResponse): Error {
    const code = Number(/Error\(Contract, #(\d+)\)/.exec(failure.error)?.[1]);
    // Every contract numbers its own errors, so check which one refused before explaining it.
    const source = failingContract(failure.events);
    if (source === null || source === this.id) {
      const known = this.errors[code];
      if (known) return new EscrowContractError(code, known[0], known[1]);
    } else {
      const known = USDC_ERRORS[code];
      if (known) return new UsdcError(code, known[0], known[1]);
    }
    return new Error(failure.error);
  }
}

/** An event cursor starts with the ledger it has reached, in the high half of a 64-bit number. */
export function cursorLedger(cursor: string): number {
  return Number(BigInt(cursor.split("-")[0]) >> 32n);
}

function failingContract(events: xdr.DiagnosticEvent[]): string | null {
  for (const diagnostic of events) {
    const event = diagnostic.event();
    const [name] = event.body().v0().topics();
    const id = event.contractId();
    if (id && name?.switch().name === "scvSymbol" && name.sym().toString() === "error") {
      return StrKey.encodeContract(id as unknown as Buffer);
    }
  }
  return null;
}

export const topic = (name: string) => xdr.ScVal.scvSymbol(name);
