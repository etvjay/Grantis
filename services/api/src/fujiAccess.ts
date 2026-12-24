/**
 * Direct Avalanche Fuji read client for PaidGrantedPass.getPass(address).
 * Selector: keccak256("getPass(address)")[0..4] = 0xe3cd7c03
 */
export const GET_PASS_SELECTOR = "0xe3cd7c03";

export interface LiveAccessResult {
  wallet: `0x${string}`;
  active: boolean;
  expiresAt: string | null;
  expiresAtUnix: number;
  checkedBlock: number;
  checkedAt: string;
  contractAddress: `0x${string}`;
  source: "avalanche-fuji-direct";
}

export class AccessUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccessUnavailableError";
  }
}

export function isValidEvmAddress(value: string): value is `0x${string}` {
  return /^0x[0-9a-fA-F]{40}$/.test(value);
}

export function encodeGetPassCalldata(wallet: `0x${string}`): `0x${string}` {
  const padded = wallet.slice(2).toLowerCase().padStart(64, "0");
  return `${GET_PASS_SELECTOR}${padded}`;
}

export function decodeGetPassResult(hex: string): {
  active: boolean;
  expiresAtUnix: number;
  checkedBlock: number;
} {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (clean.length < 192) {
    throw new AccessUnavailableError("Unexpected getPass response length");
  }
  const activeWord = BigInt(`0x${clean.slice(0, 64)}`);
  const expiresAtWord = BigInt(`0x${clean.slice(64, 128)}`);
  const checkedBlockWord = BigInt(`0x${clean.slice(128, 192)}`);
  return {
    active: activeWord !== 0n,
    expiresAtUnix: Number(expiresAtWord),
    checkedBlock: Number(checkedBlockWord),
  };
}

export async function readLiveFujiAccess(params: {
  rpcUrl: string;
  passContractAddress: string | null;
  wallet: `0x${string}`;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<LiveAccessResult> {
  if (!params.passContractAddress || !isValidEvmAddress(params.passContractAddress)) {
    throw new AccessUnavailableError("Pass contract address not configured");
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 6000);

  try {
    const res = await fetchFn(params.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_call",
        params: [
          {
            to: params.passContractAddress,
            data: encodeGetPassCalldata(params.wallet),
          },
          "latest",
        ],
      }),
    });

    if (!res.ok) {
      throw new AccessUnavailableError(`Fuji RPC HTTP ${res.status}`);
    }
    const body = (await res.json()) as { result?: string; error?: { message?: string } };
    if (body.error || !body.result || body.result === "0x") {
      throw new AccessUnavailableError(body.error?.message ?? "Empty eth_call result");
    }

    const decoded = decodeGetPassResult(body.result);
    return {
      wallet: params.wallet.toLowerCase() as `0x${string}`,
      active: decoded.active,
      expiresAt:
        decoded.expiresAtUnix > 0 ? new Date(decoded.expiresAtUnix * 1000).toISOString() : null,
      expiresAtUnix: decoded.expiresAtUnix,
      checkedBlock: decoded.checkedBlock,
      checkedAt: new Date().toISOString(),
      contractAddress: params.passContractAddress.toLowerCase() as `0x${string}`,
      source: "avalanche-fuji-direct",
    };
  } catch (err) {
    if (err instanceof AccessUnavailableError) throw err;
    throw new AccessUnavailableError(
      err instanceof Error ? err.message : "Failed to read Avalanche Fuji access"
    );
  } finally {
    clearTimeout(timer);
  }
}
