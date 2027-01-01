import { Link } from "../routing/router";
import { PassArt } from "./ui/PassArt";

const SIDE_KEY = "grantis:side";

/** The side someone was on last time, so they don't have to choose again. */
export function lastSide(): "studio" | "me" | null {
  try {
    const side = window.localStorage.getItem(SIDE_KEY);
    return side === "studio" || side === "me" ? side : null;
  } catch {
    return null;
  }
}
export function rememberSide(side: "studio" | "me") {
  try {
    window.localStorage.setItem(SIDE_KEY, side);
  } catch {
    // They'll choose again next time.
  }
}

/** One wallet can do both, so this asks what someone came for, not who they are. */
export function Doors({ onNavigate }: { onNavigate: (to: string) => void }) {
  return (
    <main className="ws-public">
      <header>
        <h1 className="ws-h1">Which side are you on today?</h1>
        <p className="ws-lead">You can be on both. Switch whenever you like.</p>
      </header>
      <div className="ws-doors">
        <Link to="/app/studio" onNavigate={onNavigate} className="ws-doorway">
          <PassArt id={66} />
          <span>
            <strong>I run a studio</strong>
            <small>Sell passes, say who gets in, pay your instructors and run the door.</small>
          </span>
        </Link>
        <Link to="/app/me" onNavigate={onNavigate} className="ws-doorway">
          <PassArt id={74} />
          <span>
            <strong>I’m here for my passes</strong>
            <small>See what you hold and why, show your code at the door, and get your money back if it’s a no.</small>
          </span>
        </Link>
      </div>
      <p className="ws-dim">
        Just looking?{" "}
        <Link to="/app/sample/studio" onNavigate={onNavigate} className="lg-link">
          Walk around a sample studio
        </Link>{" "}
        with made-up people, and no wallet.
      </p>
    </main>
  );
}
