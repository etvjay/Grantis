import type { SignedPayment, SourceChain } from "@grantis-stellar/sdk/studio";

/** A payment on its way from another chain. Kept so closing the page never loses it. */
export interface Travel {
  chain: SourceChain;
  hash: string;
  title: string;
}

const STORAGE_KEY = "grantis:travels";

export function travels(): Travel[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]") as Travel[];
    return Array.isArray(list) ? list.filter((t) => /^0x[0-9a-f]{64}$/i.test(t.hash)) : [];
  } catch {
    return [];
  }
}

function save(list: Travel[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // The link in the address bar still works.
  }
}

export const rememberTravel = (travel: Travel) => save([travel, ...travels().filter((t) => t.hash !== travel.hash)]);
export const forgetTravel = (hash: string) => save(travels().filter((t) => t.hash !== hash));

/** A payment the buyer signed, kept from before it's sent until we know what became of it. */
export interface Unsure {
  payment: SignedPayment;
  signature: `0x${string}`;
}

const UNSURE_KEY = "grantis:unsure-payment";

/** Asking about this exact payment first is what stops a lost connection from charging someone twice. */
export function unsurePayment(buyer: string, passId: number): Unsure | null {
  try {
    const kept = JSON.parse(window.localStorage.getItem(UNSURE_KEY) ?? "null") as Unsure | null;
    return kept && kept.payment.passId === passId && kept.payment.buyer.toLowerCase() === buyer.toLowerCase() ? kept : null;
  } catch {
    return null;
  }
}

export function keepUnsure(payment: Unsure | null) {
  try {
    if (payment) window.localStorage.setItem(UNSURE_KEY, JSON.stringify(payment));
    else window.localStorage.removeItem(UNSURE_KEY);
  } catch {
    // Then it only lasts as long as the request does.
  }
}
