import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { XIcon, type IconProps } from "@phosphor-icons/react";
import { Glass } from "./Glass";
import { playGenie } from "./genie";
import { play, type SoundName } from "./sound";

export interface DockApp {
  id: string;
  label: string;
  /** Under the icon on phones. */
  short: string;
  Icon: ComponentType<IconProps>;
  sound: SoundName;
  /** What its window shows. */
  body?: ReactNode;
  /** For icons that go somewhere instead of opening a window. */
  go?: () => void;
  /** You are already there. */
  here?: boolean;
}

export interface DockHandle {
  open: (id: string) => void;
}

const REST = 54;
const PEAK = 78;

function DockIcon({
  app,
  mouseX,
  still,
  running,
  onOpen,
  register,
}: {
  app: DockApp;
  mouseX: MotionValue<number>;
  still: boolean;
  running: boolean;
  onOpen: () => void;
  register: (el: HTMLButtonElement | null) => void;
}) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const [tip, setTip] = useState(false);
  const size = useSpring(
    useTransform(mouseX, (x) => {
      const r = ref.current?.getBoundingClientRect();
      if (still || !r || !Number.isFinite(x)) return REST;
      const d = Math.abs(x - (r.left + r.width / 2));
      return REST + (PEAK - REST) * Math.max(0, 1 - d / 150) ** 1.4;
    }),
    { stiffness: 340, damping: 24, mass: 0.35 },
  );

  return (
    <motion.div
      className="lg-dock-slot"
      style={{ width: size, height: size }}
      onPointerEnter={(e) => e.pointerType === "mouse" && setTip(true)}
      onPointerLeave={() => setTip(false)}
    >
      <AnimatePresence>
        {tip && (
          <motion.span
            className="lg-tip"
            aria-hidden="true"
            initial={{ opacity: 0, y: 8, scale: 0.86, x: "-50%" }}
            animate={{ opacity: 1, y: 0, scale: 1, x: "-50%" }}
            exit={{ opacity: 0, y: 4, scale: 0.94, x: "-50%" }}
            transition={{ type: "spring", stiffness: 460, damping: 26 }}
          >
            {app.label}
          </motion.span>
        )}
      </AnimatePresence>
      <button
        type="button"
        ref={(el) => {
          ref.current = el;
          register(el);
        }}
        className="lg-icon"
        data-quiet
        data-running={running || undefined}
        aria-label={app.label}
        aria-haspopup={app.go ? undefined : "dialog"}
        aria-current={app.here ? "page" : undefined}
        onClick={onOpen}
        onFocus={(e) => e.target.matches(":focus-visible") && setTip(true)}
        onBlur={() => setTip(false)}
      >
        <app.Icon weight="duotone" aria-hidden="true" />
      </button>
      <span className="lg-dock-label" aria-hidden="true">
        {app.short}
      </span>
    </motion.div>
  );
}

export const Dock = forwardRef<
  DockHandle,
  {
    apps: readonly DockApp[];
    label: string;
    ready: boolean;
    still: boolean;
    onOpenChange: (open: boolean) => void;
  }
>(function Dock({ apps, label, ready, still, onOpenChange }, handle) {
  const [app, setApp] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const busy = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const icons = useRef<Record<string, HTMLButtonElement | null>>({});
  const returnTo = useRef<HTMLElement | null>(null);
  const mouseX = useMotionValue(Infinity);

  const bounce = (id: string) => {
    if (still) return;
    icons.current[id]?.animate(
      { translate: ["0 0", "0 -20px", "0 0", "0 -7px", "0 0"] },
      { duration: 620, easing: "cubic-bezier(0.3, 0, 0.3, 1)" },
    );
  };

  const close = useCallback(async () => {
    if (busy.current || !app) return;
    busy.current = true;
    const icon = icons.current[app];
    play("genieClose");
    if (!still && panel.current && icon) {
      const done = playGenie(panel.current, icon, "close");
      setShown(false);
      await done;
    }
    setShown(false);
    setApp(null);
    busy.current = false;
    onOpenChange(false);
    returnTo.current?.focus({ preventScroll: true });
  }, [app, still, onOpenChange]);

  const open = useCallback(
    (id: string) => {
      const next = apps.find((a) => a.id === id);
      if (busy.current || !next) return;
      if (app === id) {
        void close();
        return;
      }
      const launch = () => {
        returnTo.current = document.activeElement as HTMLElement | null;
        bounce(id);
        play(next.sound);
        if (next.go) next.go();
        else setApp(id);
      };
      if (app) void close().then(launch);
      else launch();
    },
    [app, apps, close],
  );

  useImperativeHandle(handle, () => ({ open }), [open]);

  useLayoutEffect(() => {
    if (!app || !panel.current) return;
    let live = true;
    const el = panel.current;
    const icon = icons.current[app];
    const reveal = () => {
      if (!live) return;
      setShown(true);
      // Freezing the page restyles all of it, so wait until the genie has finished.
      onOpenChange(true);
      busy.current = false;
    };
    if (still || !icon) reveal();
    else {
      busy.current = true;
      play("genieOpen");
      void playGenie(el, icon, "open").then(reveal);
    }
    return () => {
      live = false;
    };
  }, [app, still, onOpenChange]);

  // A hidden button can't take focus, so wait until the window has been drawn.
  useEffect(() => {
    if (shown) panel.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
  }, [shown]);

  // Following a link out of a window takes the dock away with the page still held. Let it go.
  useEffect(() => () => onOpenChange(false), [onOpenChange]);

  useEffect(() => {
    if (!app) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") void close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [app, close]);

  const current = apps.find((a) => a.id === app);

  return (
    <>
      <AnimatePresence>
        {current && (
          <motion.div
            key="veil"
            className="lg-veil"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
            onClick={() => void close()}
          />
        )}
      </AnimatePresence>

      {current && (
        <div className="lg-window-stage">
          <div
            ref={panel}
            className="lg-window-frame"
            style={{ visibility: shown ? "visible" : "hidden" }}
          >
            <Glass
              radius={26}
              depth={26}
              bend={58}
              blur={7}
              className="lg-window"
              role="dialog"
              aria-label={current.label}
            >
              <header className="lg-window-bar">
                <h2>{current.label}</h2>
                <button
                  type="button"
                  className="lg-icon-btn"
                  data-first
                  data-quiet
                  aria-label={`Close ${current.label}`}
                  onClick={() => void close()}
                >
                  <XIcon size={16} aria-hidden="true" />
                </button>
              </header>
              <div className="lg-window-body">
                {current.body}
              </div>
            </Glass>
          </div>
        </div>
      )}

      <motion.div
        className="lg-dock-wrap"
        inert={!ready}
        initial={false}
        animate={{ y: ready ? 0 : 130, opacity: ready ? 1 : 0 }}
        transition={{ type: "spring", stiffness: 150, damping: 18, delay: ready ? 0.35 : 0 }}
      >
        <Glass
          radius={26}
          depth={16}
          bend={38}
          blur={4}
          className="lg-dock"
          role="toolbar"
          aria-label={label}
          onPointerMove={(e) => e.pointerType === "mouse" && mouseX.set(e.clientX)}
          onPointerLeave={() => mouseX.set(Infinity)}
        >
          {apps.map((a) => (
            <DockIcon
              key={a.id}
              app={a}
              mouseX={mouseX}
              still={still}
              running={app === a.id || Boolean(a.here)}
              onOpen={() => open(a.id)}
              register={(el) => {
                icons.current[a.id] = el;
              }}
            />
          ))}
        </Glass>
      </motion.div>
    </>
  );
});
