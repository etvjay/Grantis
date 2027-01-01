import { Component, type ReactNode } from "react";

const TRIED = "grantis:reloaded-at";
/** Every browser words a file that wouldn't load differently. */
const MISSING_FILE = /dynamically imported module|importing a module script|module script failed|preload/i;

/**
 * Without this, one file that fails to load leaves a blank page. That happens on a weak connection,
 * and in a tab that was open while a new version went live.
 */
export class Crashed extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error: Error) {
    if (!MISSING_FILE.test(error.message)) return;
    try {
      // Once is usually enough. Twice in a minute means reloading isn't helping.
      if (Date.now() - Number(sessionStorage.getItem(TRIED) ?? 0) < 60_000) return;
      sessionStorage.setItem(TRIED, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeContent: "center", justifyItems: "start", gap: 16, padding: 24 }} role="alert">
        <h1 style={{ margin: 0, font: '400 34px/1.15 "Newsreader Variable", serif', color: "#ecd9b4" }}>This page didn’t load properly</h1>
        <p style={{ margin: 0, maxWidth: 440, lineHeight: 1.6, color: "#d8d0c2" }}>
          Anything you already paid is safe on Stellar. Reload to carry on.
        </p>
        <button type="button" className="lg-btn lg-btn-gold" onClick={() => window.location.reload()}>
          Reload
        </button>
      </main>
    );
  }
}
