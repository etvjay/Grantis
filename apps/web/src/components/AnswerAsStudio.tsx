import type { Wallets } from "../app/useWallets";

/**
 * Someone trying both sides with two test wallets has just paid as the buyer. This takes them back
 * to the studio's side in one tap.
 */
export function AnswerAsStudio({
  studio,
  wallets,
  onNavigate,
}: {
  studio: string;
  wallets: Wallets;
  onNavigate: (to: string) => void;
}) {
  if (!wallets.testWallets.includes(studio)) return null;
  return (
    <button
      type="button"
      className="gr-btn-copper"
      onClick={() => {
        wallets.switchTestWallet(studio);
        onNavigate("/app");
      }}
    >
      Answer it as the studio
    </button>
  );
}
