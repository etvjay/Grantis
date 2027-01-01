import { SorobanContract, arg, topic, type ContractErrors, type EscrowClientOptions } from "./soroban.js";

/** GrantisHandleRegistry on Stellar testnet. First come, first served, and nobody can take one back. */
export const NAME_REGISTRY_CONTRACT_ID = "CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ";

export const NAME_ERRORS: ContractErrors = {
  1: ["InvalidHandle", "That name is empty or too long."],
  2: ["HandleAlreadyTaken", "Someone already has that name. Try another."],
  3: ["HandleNotFound", "Nobody has that name yet."],
};

/** Names that work in a link: 2 to 32 characters, starting with a letter or a number. */
export const NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{1,31}$/;

export interface Name {
  name: string;
  /** Wallet that can change it. */
  owner: string;
  /** Wallet that gets paid, and that answers orders. */
  payTo: string;
  /** Unix seconds. */
  updatedAt: number;
}

export interface NamesClient {
  readonly contractId: string;
  /** Who a name belongs to, or null if nobody has it. Accepts "maya" and "@maya". */
  resolve(name: string): Promise<Name | null>;
  /** Take a free name. The signer owns it and, unless you say otherwise, gets paid. */
  claim(name: string, payTo?: string): Promise<{ name: string; txHash: string }>;
  /** Point your name at another wallet. The signer must own it. */
  update(name: string, payTo: string): Promise<{ txHash: string }>;
  /** Names a wallet claimed in about the last day, newest first. */
  listRecent(owner: string): Promise<string[]>;
}

/** Turns "@Maya " into "maya", or throws if it can't be a name. */
export function cleanName(input: string): string {
  const name = input.trim().replace(/^@/, "").toLowerCase();
  if (!NAME_PATTERN.test(name)) {
    throw new Error("A name is 2 to 32 letters, numbers, dashes or underscores, and starts with a letter or number.");
  }
  return name;
}

/** Short names for studios, so a checkout link can say /@maya instead of a wallet address. */
export function createNamesClient(options: EscrowClientOptions = {}): NamesClient {
  const contract = new SorobanContract(options, NAME_REGISTRY_CONTRACT_ID, NAME_ERRORS);
  const me = () => {
    if (!options.signer) throw new Error("Pass a signer to the client to send transactions.");
    return options.signer.address;
  };
  // The registry can also point at a router and a pass contract. Checkout doesn't use them.
  const unused = [arg.string(""), arg.string("")];

  return {
    contractId: contract.id,

    async resolve(input) {
      const name = cleanName(input);
      const found = (await contract.read("resolve_handle", arg.string(name))) as Record<string, unknown> | null;
      return (
        found && {
          name,
          owner: String(found.owner),
          payTo: String(found.payout_account),
          updatedAt: Number(found.updated_at),
        }
      );
    },

    async claim(input, payTo) {
      const name = cleanName(input);
      const { txHash } = await contract.write("claim_handle", [
        arg.string(name),
        arg.address(me()),
        arg.address(payTo ?? me()),
        ...unused,
      ]);
      return { name, txHash };
    },

    async update(input, payTo) {
      const now = await this.resolve(input);
      if (now && now.owner !== me()) throw new Error("Only the wallet that owns this name can change it.");
      const { txHash } = await contract.write("update_handle", [
        arg.string(cleanName(input)),
        arg.address(payTo),
        ...unused,
      ]);
      return { txHash };
    },

    async listRecent(owner) {
      const found = await contract.events([[topic("handle_claimed"), "*"]]);
      const mine = found.filter((e) => e.data.owner === owner).map((e) => String(e.topics[0]));
      return [...new Set(mine)].filter((n) => NAME_PATTERN.test(n)).reverse();
    },
  };
}
