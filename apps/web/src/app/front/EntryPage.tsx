import { Link } from "../../routing/router";

/** Where an ordinary camera lands when it scans an entry code. */
export function EntryPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  return (
    <main className="ws-public ws-narrow">
      <div className="ws-empty">
        <h1 className="ws-h1">That’s an entry code</h1>
        <p>It lets one person into one studio, and it’s only good for two minutes. To check it, open your studio’s door and scan it from there.</p>
        <div className="ws-acts">
          <Link to="/app/studio/door" onNavigate={onNavigate} className="lg-btn lg-btn-gold">
            Open my studio’s door
          </Link>
          <Link to="/app/me" onNavigate={onNavigate} className="lg-btn">
            See my passes
          </Link>
        </div>
      </div>
    </main>
  );
}
