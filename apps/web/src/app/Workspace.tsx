import { useEffect, useRef, useState, type ReactNode } from "react";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  BookOpenIcon,
  BriefcaseIcon,
  CoinsIcon,
  DotsThreeIcon,
  HandCoinsIcon,
  HouseIcon,
  IdentificationCardIcon,
  MagnifyingGlassIcon,
  QrCodeIcon,
  ReceiptIcon,
  StorefrontIcon,
  TicketIcon,
  TrayIcon,
  UsersIcon,
  UsersThreeIcon,
  type Icon,
} from "@phosphor-icons/react";
import { BrandMark } from "../components/AppHeader";
import { SoundButton } from "../landing/SoundButton";
import { useFeel } from "../landing/feel";
import { prepareSound } from "../landing/sound";
import { Link } from "../routing/router";
import { WalletMenu } from "./WalletMenu";
import { useDesk } from "./desk/Desk";
import { canApprove, canOpenDoor, waiting } from "./desk/stats";
import { resetSample } from "./desk/sample";
import { shortWallet } from "./desk/text";
import "../landing/landing.css";
import "./app.css";
import "./workspace.css";

export type Space = "studio" | "me";

interface Item {
  page: string;
  label: string;
  /** For the bar at the bottom of a phone. */
  short?: string;
  Icon: Icon;
  badge?: number;
  /** Goes somewhere other than this space. */
  to?: string;
}

const pathOf = (space: Space, page: string) => `/app/${space}${page ? `/${page}` : ""}`;

/** The sidebar, the switch between the two sides, and whatever page is open. */
export function Workspace({ space, page, children }: { space: Space; page: string; children: ReactNode }) {
  const desk = useDesk();
  const { go, to, sample, owner, at, studio, book, mine, wallets } = desk;
  const root = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const still = Boolean(useReducedMotion());
  useFeel(root, still);
  useEffect(() => {
    const t = window.setTimeout(prepareSound, 700);
    return () => window.clearTimeout(t);
  }, []);
  const where = `${space}/${at}/${page}`;
  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
    setMore(false);
  }, [where]);

  const mineAt = mine.data?.work.find((w) => w.studio === at);
  const held = waiting(book.data?.orders ?? []).length;
  const noStudio = owner && studio.phase === "ready" && !studio.data?.studio;
  const person = mine.data?.person;
  const jobs = mine.data?.work ?? [];

  const groups: { title: string; items: Item[] }[] =
    space === "studio"
      ? owner
        ? noStudio
          ? [{ title: "Start here", items: [{ page: "", label: "Open your studio", Icon: StorefrontIcon }] }]
          : [
              {
                title: "Today",
                items: [
                  { page: "", label: "Home", Icon: HouseIcon },
                  { page: "orders", label: "Orders", Icon: TrayIcon, badge: held },
                  { page: "door", label: "Door", Icon: QrCodeIcon },
                ],
              },
              {
                title: "Studio",
                items: [
                  { page: "passes", label: "Passes", Icon: TicketIcon },
                  { page: "people", label: "People", Icon: UsersIcon },
                  { page: "team", label: "Team", Icon: UsersThreeIcon },
                  { page: "money", label: "Money", Icon: CoinsIcon },
                ],
              },
              { title: "Setup", items: [{ page: "profile", label: "Studio page", Icon: StorefrontIcon }] },
            ]
        : [
            {
              title: book.data?.studio?.title ?? "Where you work",
              items: [
                ...(mineAt && canApprove(mineAt) ? [{ page: "orders", label: "Orders", Icon: TrayIcon, badge: held }] : []),
                ...(mineAt && canOpenDoor(mineAt) ? [{ page: "door", label: "Door", Icon: QrCodeIcon }] : []),
              ],
            },
          ]
      : [
          {
            title: "Yours",
            items: [
              { page: "", label: "My passes", Icon: TicketIcon },
              { page: "payments", label: "Payments", Icon: ReceiptIcon },
              { page: "find", label: "Find a studio", Icon: MagnifyingGlassIcon },
            ],
          },
          {
            title: "Work and giving",
            items: [
              { page: "work", label: "Work and pay", short: "Work", Icon: BriefcaseIcon, badge: jobs.length && mine.data?.earnings.length === 0 ? jobs.length : undefined },
              { page: "sponsor", label: "Sponsoring", Icon: HandCoinsIcon },
            ],
          },
          { title: "You", items: [{ page: "id", label: "Your ID", Icon: IdentificationCardIcon, badge: mine.data?.invitedBy ? 1 : undefined }] },
        ];

  const href = (item: Item) => (owner || space === "me" ? to(pathOf(space, item.page)) : `/app/at/${at}/${item.page}`);
  const all = groups.flatMap((g) => g.items);
  const wanted =
    space === "studio" ? (noStudio ? [""] : owner ? ["", "orders", "door", "passes"] : ["orders", "door"]) : ["", "payments", "work", "id"];
  const tabs = all.filter((i) => wanted.includes(i.page));
  const rest = all.filter((i) => !tabs.includes(i));

  const entry = (item: Item, tab = false) => (
    <Link
      key={item.page}
      to={href(item)}
      onNavigate={go}
      className="ws-link"
      aria-current={item.page === page ? "page" : undefined}
    >
      <item.Icon size={19} weight={item.page === page ? "fill" : "regular"} aria-hidden="true" />
      <span>{(tab && item.short) || item.label}</span>
      {Boolean(item.badge) && (
        <b>
          {item.badge}
          <span className="lg-sr"> waiting</span>
        </b>
      )}
    </Link>
  );

  // Shown in the sidebar or, on a phone, at the top. Each needs its own moving pill.
  const switcher = (spot: string) => (
    <div className="ws-switch" role="group" aria-label="Which side to show">
      {(["studio", "me"] as const).map((side) => (
        <Link key={side} to={to(pathOf(side, ""))} onNavigate={go} aria-current={space === side ? "true" : undefined}>
          {space === side && (
            <motion.i layoutId={`ws-side-${spot}`} aria-hidden="true" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
          )}
          <span>{side === "studio" ? "Studio" : "My passes"}</span>
        </Link>
      ))}
    </div>
  );

  const title = space === "studio" ? book.data?.studio?.title : person?.handle ? `@${person.handle}` : null;
  const under =
    space === "studio"
      ? owner
        ? book.data?.studio && `@${book.data.studio.handle}`
        : mineAt && `You’re on the team as ${mineAt.role || mineAt.name}`
      : desk.me && person?.handle
        ? shortWallet(person.address)
        : null;

  return (
    <MotionConfig reducedMotion="user">
      <div ref={root} className="lg-root ap-root ws-ui ws-root">
        <div className="ws-wall" aria-hidden="true" />
        <div className="ws-frame">
          <a className="ap-skip" href="#main">
            Skip to the page
          </a>
          <aside className="ws-side">
            <Link to="/" onNavigate={go} className="lg-brand">
              <BrandMark />
              Grantis
            </Link>
            {switcher("side")}
            {title && (
              <div className="ws-here">
                <strong>{title}</strong>
                {under && <small>{under}</small>}
              </div>
            )}
            <nav aria-label={space === "studio" ? "Studio" : "My passes"}>
              {groups
                .filter((g) => g.items.length)
                .map((g) => (
                  <div key={g.title}>
                    <h2>{g.title}</h2>
                    {g.items.map((item) => entry(item))}
                  </div>
                ))}
            </nav>
            <div className="ws-side-foot">
              <Link to="/docs" onNavigate={go} className="ws-link">
                <BookOpenIcon size={19} aria-hidden="true" />
                <span>Docs</span>
              </Link>
            </div>
          </aside>

          <div className="ws-main" ref={main}>
            <div className="ws-top">
              <Link to="/" onNavigate={go} className="lg-brand ws-top-brand" aria-label="Grantis, start page">
                <BrandMark />
              </Link>
              <div className="ws-top-switch">{switcher("top")}</div>
              <span className="ws-net">Test network, test money</span>
              <div className="ws-top-end">
                <SoundButton />
                {!sample && <WalletMenu wallets={wallets} onNavigate={go} />}
              </div>
            </div>
            {sample && (
              <div className="ws-sample">
                <span>
                  <strong>This is a sample.</strong> The people and the money are made up, so press anything.
                </span>
                <button type="button" onClick={resetSample}>
                  Start over
                </button>
                <Link to="/app" onNavigate={go}>
                  Use it for real
                </Link>
              </div>
            )}
            <motion.main
              key={where}
              id="main"
              tabIndex={-1}
              className="ws-page"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.main>
          </div>

          <nav className="ws-tabs" aria-label={space === "studio" ? "Studio" : "My passes"}>
            {tabs.map((item) => entry(item, true))}
            {rest.length > 0 && (
              <button
                type="button"
                className="ws-link"
                aria-expanded={more}
                aria-controls="ws-more"
                data-here={rest.some((i) => i.page === page) || undefined}
                onClick={() => setMore((v) => !v)}
              >
                <DotsThreeIcon size={19} weight="bold" aria-hidden="true" />
                <span>More</span>
                {rest.some((i) => i.badge) && <b aria-hidden="true">•</b>}
              </button>
            )}
          </nav>
          {more && (
            <div id="ws-more" className="ws-more">
              {rest.map((item) => entry(item))}
              <Link to="/docs" onNavigate={go} className="ws-link">
                <BookOpenIcon size={19} aria-hidden="true" />
                <span>Docs</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
