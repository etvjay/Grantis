import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type RelayResult =
  | { status: "submitted"; stdout: string; txHash: string | null }
  | { status: "already_received"; detail: string }
  | { status: "failed"; detail: string };

/**
 * Submits `CctpForwarder.mint_and_forward(message, attestation)` via Stellar CLI.
 * Treats an already-consumed nonce as `already_received` so the caller reconciles
 * the original payout instead of asking the buyer to burn again.
 */
export async function submitMintAndForward(params: {
  cctpForwarderContractId: string;
  sourceAccountAlias: string;
  network?: string;
  messageHex: `0x${string}` | string;
  attestationHex: `0x${string}` | string;
  stellarBin?: string;
}): Promise<RelayResult> {
  const bin = params.stellarBin ?? "stellar";
  const msgClean = params.messageHex.replace(/^0x/, "");
  const attClean = params.attestationHex.replace(/^0x/, "");

  try {
    const { stdout, stderr } = await execFileAsync(
      bin,
      [
        "contract",
        "invoke",
        "--id",
        params.cctpForwarderContractId,
        "--source-account",
        params.sourceAccountAlias,
        "--network",
        params.network ?? "testnet",
        "--",
        "mint_and_forward",
        "--message",
        msgClean,
        "--attestation",
        attClean,
      ],
      { timeout: 90_000 }
    );
    const combined = `${stdout}\n${stderr}`;
    const txMatch = combined.match(/Signing transaction:\s*([0-9a-fA-F]{64})/);
    return {
      status: "submitted",
      stdout: combined,
      txHash: txMatch ? txMatch[1] : null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/already received|nonce already|DuplicateMessage/i.test(msg)) {
      return { status: "already_received", detail: msg };
    }
    return { status: "failed", detail: msg };
  }
}
