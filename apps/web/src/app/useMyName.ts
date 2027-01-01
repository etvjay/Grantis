import { useCallback, useEffect, useState } from "react";
import { names, namesSignedBy } from "../wallets/escrowClient";
import { readyTestWallet, testWalletSecret } from "../wallets/testWallet";

const STORAGE_KEY = "grantis:names";

/** The registry can't be asked "what is this wallet called?", so the browser remembers. */
function remembered(): Record<string, string> {
  try {
    return (JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, string>) ?? {};
  } catch {
    return {};
  }
}

function remember(address: string, name: string) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...remembered(), [address]: name }));
  } catch {
    // The link keeps working. It just won't be filled in here next time.
  }
  window.dispatchEvent(new Event("grantis-name"));
}

/** Someone else may use the name, or it may have been moved, so always check it still pays this wallet. */
async function confirmed(address: string, name: string | undefined): Promise<string | null> {
  return name && (await names.resolve(name))?.payTo === address ? name : null;
}

export function useMyName(address: string | null) {
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    setName(null);
    if (!address) return;
    let live = true;
    const look = async () => {
      const found =
        (await confirmed(address, remembered()[address])) ??
        (await confirmed(address, (await names.listRecent(address))[0]));
      if (live) setName(found);
    };
    const again = () => void look().catch(() => {}); // Without an answer, the long link still works.
    again();
    window.addEventListener("grantis-name", again);
    return () => {
      live = false;
      window.removeEventListener("grantis-name", again);
    };
  }, [address]);

  const claim = useCallback(
    async (wanted: string) => {
      if (!address) return;
      // A name you already own just needs remembering on this device.
      const taken = await names.resolve(wanted);
      if (taken?.payTo === address) return remember(address, taken.name);
      if (taken) throw new Error(`@${taken.name} is taken. Try another.`);
      if (testWalletSecret(address)) await readyTestWallet(address, "0");
      remember(address, (await namesSignedBy(address).claim(wanted)).name);
    },
    [address],
  );

  return { name, claim };
}
