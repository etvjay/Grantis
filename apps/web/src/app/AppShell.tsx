import { useEffect, useRef, useState, type ReactNode } from "react";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import { BrandMark } from "../components/AppHeader";
import { DropGroup } from "../landing/Drop";
import { Glass } from "../landing/Glass";
import { SoundButton } from "../landing/SoundButton";
import { useFeel } from "../landing/feel";
import { prepareSound } from "../landing/sound";
import { Link } from "../routing/router";
import { WalletMenu } from "./WalletMenu";
import type { Wallets } from "./useWallets";
import "../landing/landing.css";
import "./app.css";
import "./workspace.css";

/** The hall you wait in, and the one behind the door. */
const SCENES = { threshold: "/scene-hero.webp", inside: "/scene-protocol.webp" } as const;

/**
 * Everything past the landing page sits in here: same stone, same glass, same sounds. It stays
 * mounted as you move around, so the room changes behind you instead of the page reloading.
 */
export function AppShell({
  wallets,
  onNavigate,
  scene,
  pageKey,
  children,
}: {
  wallets: Wallets;
  onNavigate: (to: string) => void;
  scene: keyof typeof SCENES;
  pageKey: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const still = Boolean(useReducedMotion());
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set([scene]));
  useFeel(root, still);

  useEffect(() => setSeen((s) => (s.has(scene) ? s : new Set([...s, scene]))), [scene]);
  useEffect(() => {
    const t = window.setTimeout(prepareSound, 700);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div ref={root} className="lg-root ap-root ws-ui">
        <div className="lg-stage" aria-hidden="true">
          {(Object.keys(SCENES) as (keyof typeof SCENES)[]).map((name) =>
            seen.has(name) ? (
              <img
                key={name}
                src={SCENES[name]}
                alt=""
                decoding="async"
                data-scene-name={name === "threshold" ? "hero" : name}
                data-on={name === scene || undefined}
              />
            ) : null,
          )}
          <div className="lg-stage-shade" data-room={scene} />
          <div className="lg-stage-glow" />
        </div>

        <div>
          <a className="ap-skip" href="#main">
            Skip to the page
          </a>
          <header className="lg-nav-wrap">
            <Glass radius={24} depth={16} bend={34} blur={5} className="lg-nav">
              <nav aria-label="Primary">
                <Link to="/" onNavigate={onNavigate} className="lg-brand">
                  <BrandMark />
                  Grantis
                </Link>
                <DropGroup className="lg-nav-links">
                  <Link to="/app/studio" onNavigate={onNavigate} data-drop>
                    Studio
                  </Link>
                  <Link to="/app/me" onNavigate={onNavigate} data-drop>
                    My passes
                  </Link>
                  <Link to="/docs" onNavigate={onNavigate} data-drop>
                    Docs
                  </Link>
                </DropGroup>
                <div className="lg-nav-end">
                  <SoundButton />
                  <WalletMenu wallets={wallets} onNavigate={onNavigate} />
                </div>
              </nav>
            </Glass>
          </header>

          <motion.div
            key={pageKey}
            id="main"
            tabIndex={-1}
            className="ap-page"
            initial={{ opacity: 0, y: 26 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </div>

      </div>
    </MotionConfig>
  );
}
