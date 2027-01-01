import type { SourceChain } from "@grantis-stellar/sdk/studio";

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
