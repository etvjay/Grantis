/**
 * Read-only SEP-2 Federation lookup helper for human-readable `@handle` discovery.
 * Strictly informational — NEVER grants KYC, wallet ownership, or signing authority.
 */
export interface FederationEntry {
  stellarAddress: string;
  accountId: string;
  memoType?: "id" | "text" | "hash";
  memo?: string;
}

export function resolveFederationName(
  query: string,
  registry: Record<string, { payoutAccountG: string; routerContractId: string | null }>
): FederationEntry | null {
  const localPart = query.split("*")[0]?.trim().toLowerCase();
  if (!localPart) return null;
  const handle = localPart.startsWith("@") ? localPart : `@${localPart}`;
  const found = registry[handle];
  if (!found) return null;
  return {
    stellarAddress: query.includes("*") ? query : `${handle}*paid-to-granted.local`,
    accountId: found.payoutAccountG,
  };
}

export function buildStellarToml(params: {
  federationServerUrl: string;
  networkPassphrase: string;
  merchantHandle: string;
  payoutAccountG: string;
  routerContractId: string | null;
}): string {
  return [
    `NETWORK_PASSPHRASE="${params.networkPassphrase}"`,
    `FEDERATION_SERVER="${params.federationServerUrl}"`,
    "",
    "[[PRINCIPALS]]",
    `name="${params.merchantHandle}"`,
    `stellar_account="${params.payoutAccountG}"`,
    params.routerContractId ? `router_contract="${params.routerContractId}"` : "",
  ]
    .filter((line) => line !== undefined)
    .join("\n")
    .trimEnd()
    .concat("\n");
}
