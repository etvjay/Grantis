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

/** What happened when someone else was asked to pay a transaction's network fee. */
export type SponsoredSend =
  | { status: "PENDING" | "DUPLICATE" | "TRY_AGAIN_LATER"; hash: string }
  | { status: "ERROR"; why: string };

/**
 * Pays the network fee for a transaction that its owner has already signed. Null means "not this
 * one", and the owner's wallet pays as usual. A fee payer can't change what was signed.
 */
export type FeeSponsor = (method: string, signedXdr: string) => Promise<SponsoredSend | null>;

export interface EscrowClientOptions {
  /** Needed for anything that writes. Reading works without one. */
  signer?: StellarSigner;
  rpcUrl?: string;
  networkPassphrase?: string;
  /** Use your own deployment instead of the public testnet one. */
  contractId?: string;
  /** Asked to pay the network fee first. If it can't, the signer pays. */
  feeSponsor?: FeeSponsor;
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
/** The most storage entries Stellar's RPC returns at once. */
const MOST_KEYS = 200;

export const arg = {
  address: (value: string) => new Address(value).toScVal(),
  bytes: (hex: string) => nativeToScVal(fromHex(hex), { type: "bytes" }),
  i128: (value: bigint) => nativeToScVal(value, { type: "i128" }),
  u64: (value: bigint) => nativeToScVal(value, { type: "u64" }),
  u32: (value: number) => nativeToScVal(value, { type: "u32" }),
  string: (value: string) => nativeToScVal(value, { type: "string" }),
  bool: (value: boolean) => xdr.ScVal.scvBool(value),
  list: (items: xdr.ScVal[]) => xdr.ScVal.scvVec(items),
  /** A Rust enum: its name, then whatever it holds. */
  variant: (name: string, ...held: xdr.ScVal[]) => xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(name), ...held]),
  /** A Rust struct. Soroban wants the fields in alphabetical order. */
  struct: (fields: Record<string, xdr.ScVal>) =>
    xdr.ScVal.scvMap(
      Object.keys(fields)
        .sort()
        .map((name) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(name), val: fields[name] })),
    ),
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

/**
 * The newest ledger any of our transactions landed in, on each network. Public RPC is many
 * servers behind one address, and some run a few seconds late. Without this, the step after a
 * transaction can land on a server that hasn't seen it.
 */
const newestSeen = new Map<string, number>();

/** Reads on this network wait for a server that has reached this ledger. */
export function sawLedger(passphrase: string, ledger: number) {
  newestSeen.set(passphrase, Math.max(ledger, newestSeen.get(passphrase) ?? 0));
}

/** The last thing each wallet was asked to send. Stellar takes an account's transactions in order. */
const lastTurn = new Map<string, Promise<unknown>>();
/** A wallet that never answers shouldn't block its owner for good. */
const LONGEST_TURN_MS = 90_000;

/** Runs work for the same wallet one at a time, so approving two orders at once can't collide. */
export async function inTurn<T>(wallet: string, work: () => Promise<T>, longest = LONGEST_TURN_MS): Promise<T> {
  const before = lastTurn.get(wallet);
  const mine = (async () => {
    if (before) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([before.catch(() => {}), new Promise((done) => (timer = setTimeout(done, longest)))]);
      clearTimeout(timer);
    }
    return work();
  })();
  lastTurn.set(wallet, mine);
  try {
    return await mine;
  } finally {
    if (lastTurn.get(wallet) === mine) lastTurn.delete(wallet);
  }
}
/** The public server is full for a moment. It says so with a plain object, not an Error. */
export function isBusy(error: unknown): boolean {
  const { code, response } = (error ?? {}) as { code?: unknown; response?: { status?: number } };
  return code === -32004 || [429, 502, 503, 504].includes(response?.status ?? 0);
}

const RESEND_TRIES = 6;
const CONFIRM_TRIES = 30;
const CATCH_UP_TRIES = 12;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

export class SorobanContract {
  readonly id: string;
  readonly passphrase: string;
  private readonly server: rpc.Server;
  private readonly rpcUrl: string;
  private readonly signer?: StellarSigner;
  private readonly feeSponsor?: FeeSponsor;

  constructor(
    options: EscrowClientOptions,
    defaultId: string,
    private readonly errors: ContractErrors,
  ) {
    this.id = options.contractId ?? defaultId;
    this.passphrase = options.networkPassphrase ?? Networks.TESTNET;
    this.rpcUrl = options.rpcUrl ?? "https://soroban-testnet.stellar.org";
    // Plain HTTP is only ever fine for a network running on this machine.
    this.server = new rpc.Server(this.rpcUrl, { allowHttp: /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(this.rpcUrl) });
    this.signer = options.signer;
    this.feeSponsor = options.feeSponsor;
  }

  /** Sends through the fee sponsor if there is one that will, and directly if not. */
  private async submit(method: string, envelope: ReturnType<typeof TransactionBuilder.fromXDR>): Promise<SponsoredSend> {
    // Trying both is safe. They carry the same signed transaction, and Stellar takes it once.
    const sponsored = await this.feeSponsor?.(method, envelope.toXDR()).catch(() => null);
    if (sponsored) return sponsored;
    const sent = await this.server.sendTransaction(envelope);
    return sent.status === "ERROR"
      ? { status: "ERROR", why: sent.errorResult?.result().switch().name ?? "unknown" }
      : { status: sent.status, hash: sent.hash };
  }

  /** Asks again until the answer comes from a server that has seen our last transaction. */
  private async caughtUp<T extends { latestLedger: number }>(ask: () => Promise<T>): Promise<T> {
    for (let tries = 1; ; tries++) {
      let answer: T;
      try {
        answer = await ask();
      } catch (error) {
        if (!isBusy(error)) throw error;
        if (tries === CATCH_UP_TRIES) throw new Error("Stellar's server is busy. Try again in a moment.");
        await pause(1_000);
        continue;
      }
      if (answer.latestLedger >= (newestSeen.get(this.passphrase) ?? 0) || tries === CATCH_UP_TRIES) return answer;
      await pause(500);
    }
  }

  private async account(address: string): Promise<Account> {
    const key = xdr.LedgerKey.account(
      new xdr.LedgerKeyAccount({ accountId: Keypair.fromPublicKey(address).xdrAccountId() }),
    );
    const { entries } = await this.caughtUp(() => this.server.getLedgerEntries(key));
    if (!entries.length) throw new UsdcError(6, ...USDC_ERRORS[6]);
    return new Account(address, entries[0].val.account().seqNum().toString());
  }

  /** Read-only: simulated, never signed, free. */
  async read(method: string, ...args: xdr.ScVal[]): Promise<unknown> {
    const nobody = new Account(Keypair.random().publicKey(), "0");
    const call = this.build(nobody, method, args);
    const result = await this.caughtUp(() => this.server.simulateTransaction(call));
    if (rpc.Api.isSimulationError(result)) throw this.explain(result);
    return result.result ? scValToNative(result.result.retval) : null;
  }

  /** Simulates first, so a refusal shows up before the wallet opens or a fee is spent. */
  async write(
    method: string,
    args: xdr.ScVal[],
    onSubmitted?: (txHash: string) => void,
  ): Promise<{ txHash: string; value: unknown }> {
    const { signer } = this;
    if (!signer) throw new Error(`Pass a signer to the client to call ${method}.`);
    return inTurn(`${this.passphrase} ${signer.address}`, () => this.send(signer, method, args, onSubmitted, 2));
  }

  /**
   * Waits for a transaction's result. An account's transactions are numbered, so if its number has
   * been used and ours isn't on the ledger, another one took its place and ours can never happen.
   */
  private async settled(txHash: string, address: string, sequence: bigint) {
    const look = () => this.server.getTransaction(txHash).catch(() => null);
    for (let tries = 1; tries <= CONFIRM_TRIES; tries++) {
      await pause(1_000);
      const found = await look();
      if (found && found.status !== rpc.Api.GetTransactionStatus.NOT_FOUND) return found;
      if (tries % 5) continue;
      const key = xdr.LedgerKey.account(
        new xdr.LedgerKeyAccount({ accountId: Keypair.fromPublicKey(address).xdrAccountId() }),
      );
      const account = await this.server.getLedgerEntries(key).catch(() => null);
      const used = account?.entries[0]?.val.account().seqNum().toString();
      if (!account || used === undefined || BigInt(used) < sequence) continue;
      // Only a server that has seen that much of the ledger can say ours isn't there.
      const again = await look();
      if (!again || again.latestLedger < account.latestLedger) continue;
      return again.status === rpc.Api.GetTransactionStatus.NOT_FOUND ? "replaced" : again;
    }
    throw new TransactionPendingError(txHash);
  }

  private async send(
    signer: StellarSigner,
    method: string,
    args: xdr.ScVal[],
    onSubmitted: ((txHash: string) => void) | undefined,
    triesLeft: number,
  ): Promise<{ txHash: string; value: unknown }> {
    const { server } = this;
    const unsigned = this.build(await this.account(signer.address), method, args);
    const simulated = await this.caughtUp(() => server.simulateTransaction(unsigned));
    if (rpc.Api.isSimulationError(simulated)) throw this.explain(simulated);
    const ready = rpc.assembleTransaction(unsigned, withRoomToSpare(simulated)).build();

    const signed = await signer.signTransaction(ready.toXDR(), this.passphrase);
    const envelope = TransactionBuilder.fromXDR(signed, this.passphrase);
    let sent = await this.submit(method, envelope);
    // "Try again later" means it wasn't taken, usually because this wallet has one on its way already.
    for (let tries = 1; sent.status === "TRY_AGAIN_LATER" && tries < RESEND_TRIES; tries++) {
      await pause(2_000);
      sent = await this.submit(method, envelope);
    }
    if (sent.status === "TRY_AGAIN_LATER") throw new Error("Stellar is busy, so nothing was sent. Try again in a minute.");
    if (sent.status === "ERROR") {
      const { why } = sent;
      // Another transaction from this wallet got in first. Nothing of ours happened, so build a new one.
      if (why === "txBadSeq" && triesLeft > 0) {
        await pause(1_500);
        return this.send(signer, method, args, onSubmitted, triesLeft - 1);
      }
      if (why === "txInsufficientBalance") throw new Error("This wallet needs a little XLM for the network fee. Nothing was sent.");
      throw new Error(`Stellar didn't accept the transaction (${why}), so nothing happened.`);
    }
    onSubmitted?.(sent.hash);

    const done = await this.settled(sent.hash, signer.address, BigInt(ready.sequence));
    if (done === "replaced") {
      if (triesLeft > 0) return this.send(signer, method, args, onSubmitted, triesLeft - 1);
      throw new Error("This wallet is sending something else. Nothing happened here. Try again in a moment.");
    }
    if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      // A failed transaction changes nothing. Usually someone else's landed in between and changed
      // what ours had to touch, so look again and send a new one.
      if (triesLeft > 0) return this.send(signer, method, args, onSubmitted, triesLeft - 1);
      throw new Error(`Transaction ${sent.hash} did not succeed (${done.status}).`);
    }
    sawLedger(this.passphrase, done.ledger);
    return { txHash: sent.hash, value: done.returnValue ? scValToNative(done.returnValue) : null };
  }

  /**
   * Reads many storage entries at once, in the order asked for. Much faster than calling a function
   * for each. An entry that isn't there comes back as null.
   */
  async entries(keys: xdr.ScVal[]): Promise<unknown[]> {
    const wanted = keys.map((key) =>
      xdr.LedgerKey.contractData(
        new xdr.LedgerKeyContractData({
          contract: new Address(this.id).toScAddress(),
          key,
          durability: xdr.ContractDataDurability.persistent(),
        }),
      ),
    );
    const names = wanted.map((key) => key.toXDR("base64"));
    const unique = [...new Map(names.map((name, i) => [name, wanted[i]])).values()];
    const batches: xdr.LedgerKey[][] = [];
    for (let i = 0; i < unique.length; i += MOST_KEYS) batches.push(unique.slice(i, i + MOST_KEYS));
    const found = new Map<string, unknown>();
    for (const { entries } of await Promise.all(batches.map((b) => this.caughtUp(() => this.server.getLedgerEntries(...b))))) {
      for (const { key, val } of entries) {
        found.set(key.toXDR("base64"), scValToNative(val.contractData().val()));
      }
    }
    return names.map((name) => found.get(name) ?? null);
  }

  /**
   * Recent events, oldest first. The network only keeps a short history, so save what you need.
   * `since` is a time in Unix seconds to start looking from, a little before the event.
   */
  async events(topics: (xdr.ScVal | "*")[][], since?: number): Promise<ContractEvent[]> {
    const { sequence } = await this.server.getLatestLedger();
    const back = since ? Math.ceil((Date.now() / 1000 - since) / 4.9) + 120 : LOOKBACK_LEDGERS;
    const { oldestLedger } = since ? await this.server.getHealth() : { oldestLedger: 1 };
    const filters: rpc.Api.EventFilter[] = [
      {
        type: "contract",
        contractIds: [this.id],
        topics: topics.map((row) => row.map((t) => (t === "*" ? t : t.toXDR("base64")))),
      },
    ];
    const found: ContractEvent[] = [];
    let page = await this.server.getEvents({
      startLedger: Math.max(1, oldestLedger + 1, sequence - back),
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

/**
 * A simulation allows exactly what it used. If someone else's order lands first, a shared list is
 * an item longer and ours would run out of room, so ask for a little more.
 */
function withRoomToSpare(
  simulated: rpc.Api.SimulateTransactionSuccessResponse,
): rpc.Api.SimulateTransactionSuccessResponse {
  const fee = ((BigInt(simulated.minResourceFee) * 12n) / 10n + 50_000n).toString();
  const used = simulated.transactionData.build().resources();
  simulated.transactionData
    .setResources(
      Math.min(Math.ceil(used.instructions() * 1.1) + 200_000, 100_000_000),
      used.diskReadBytes() + 1_000,
      used.writeBytes() + 1_000,
    )
    .setResourceFee(fee);
  return { ...simulated, minResourceFee: fee };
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
