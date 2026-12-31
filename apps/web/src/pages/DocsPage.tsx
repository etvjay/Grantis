import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowSquareOutIcon,
  CheckIcon,
  CopyIcon,
  FileTextIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
} from "@phosphor-icons/react";
import { BrandMark } from "../components/AppHeader";
import { Blocks, useCopied } from "../docs/Markdown";
import {
  MOVED,
  NAV,
  REPO,
  SITE,
  buildSearch,
  exportMarkdown,
  headingsOf,
  pagePath,
  parsePage,
  readTokens,
  search,
  snippet,
  type SearchEntry,
} from "../docs/source";
import { Link, navigateTo } from "../routing/router";
import "../docs.css";

const RAW = import.meta.glob<string>("../docs/pages/*.md", { query: "?raw", import: "default", eager: true });
const PAGES = NAV.flatMap((g) => g.pages.map((slug) => parsePage(slug, RAW[`../docs/pages/${slug}.md`] ?? "")));
let searchIndex: SearchEntry[] | null = null;

function SearchBox({ onNavigate }: { onNavigate: (to: string) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    if (!query.trim()) return [];
    searchIndex ??= buildSearch(PAGES);
    return search(searchIndex, query);
  }, [query]);

  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);

  const goTo = (entry: SearchEntry) => {
    setOpen(false);
    setQuery("");
    input.current?.blur();
    onNavigate(`${pagePath(entry.slug)}${entry.anchor ? `#${entry.anchor}` : ""}`);
  };

  return (
    <div className="gd-search-wrap" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <label className="gd-search">
        <MagnifyingGlassIcon size={14} aria-hidden="true" />
        <input
          ref={input}
          value={query}
          role="combobox"
          aria-label="Search the docs"
          aria-expanded={open && results.length > 0}
          aria-controls="gd-results"
          aria-activedescendant={open && results[active] ? `gd-result-${active}` : undefined}
          placeholder="Search the docs"
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              input.current?.blur();
            } else if (e.key === "Enter" && results[active]) goTo(results[active]);
            else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const step = e.key === "ArrowDown" ? 1 : -1;
              setActive((a) => (a + step + results.length) % Math.max(1, results.length));
            }
          }}
        />
        <kbd>Ctrl K</kbd>
      </label>
      {open && query.trim() && (
        <ul id="gd-results" className="gd-results" role="listbox" aria-label="Search results">
          {results.map((r, i) => (
            <li
              key={`${r.slug}#${r.anchor}`}
              id={`gd-result-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerEnter={() => setActive(i)}
              onPointerDown={(e) => {
                e.preventDefault();
                goTo(r);
              }}
            >
              <small>{r.anchor ? r.page : r.group}</small>
              <strong>{r.heading}</strong>
              <span>{snippet(r.text, query)}</span>
            </li>
          ))}
          {results.length === 0 && <li className="gd-no-result">Nothing matches “{query.trim()}”.</li>}
        </ul>
      )}
    </div>
  );
}

export function DocsPage({ slug, onNavigate }: { slug: string; onNavigate: (to: string) => void }) {
  const [menu, setMenu] = useState(false);
  const [copied, copy] = useCopied();
  const [reading, setReading] = useState("");
  const at = Math.max(0, PAGES.findIndex((p) => p.slug === (MOVED[slug] ?? slug)));
  const page = PAGES[at];
  const tokens = useMemo(() => readTokens(page.body), [page]);
  const headings = useMemo(() => headingsOf(tokens), [tokens]);
  const previous = PAGES[at - 1];
  const next = PAGES[at + 1];

  // Old addresses still work, and settle on the new one.
  useEffect(() => {
    if (page.slug !== slug) navigateTo(pagePath(page.slug), true);
  }, [page.slug, slug]);

  useEffect(() => {
    const before = document.title;
    document.title = `${page.title} | Grantis docs`;
    return () => {
      document.title = before;
    };
  }, [page]);

  useEffect(() => {
    const land = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id) document.getElementById(id)?.scrollIntoView();
    };
    land();
    window.addEventListener("popstate", land);
    return () => window.removeEventListener("popstate", land);
  }, [page]);

  // Marks the section being read in the list on the right.
  useEffect(() => {
    const update = () => {
      const passed = headings.filter((h) => (document.getElementById(h.id)?.getBoundingClientRect().top ?? 1e9) < 130);
      setReading(passed.at(-1)?.id ?? "");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [headings]);

  const markdownUrl = `/docs/${page.slug}.md`;
  const question = encodeURIComponent(`Read ${SITE}${markdownUrl} so I can ask you questions about it.`);

  return (
    <div className="gd-shell">
      <a href="#gd-content" className="gd-skip">Skip to the page</a>
      <header className="gd-topbar">
        <div className="gd-topbar-left">
          <Link to="/" onNavigate={onNavigate} className="gr-brand">
            <BrandMark />
            Grantis
          </Link>
          <Link to="/docs" onNavigate={onNavigate} className="gd-badge">Docs</Link>
        </div>
        <SearchBox onNavigate={onNavigate} />
        <div className="gd-topbar-actions">
          <span className="gd-testnet">Testnet only</span>
          <button type="button" className="gd-mobile-nav-toggle" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
            {menu ? "Hide menu" : "Menu"}
          </button>
          <Link to="/@studio" onNavigate={onNavigate} className="gr-btn-copper">Open the checkout</Link>
        </div>
      </header>

      <div className="gd-layout">
        <nav className={`gd-sidebar${menu ? " is-open" : ""}`} aria-label="Documentation">
          {NAV.map(({ group, pages }) => (
            <div key={group} className="gd-nav-group">
              <div className="gd-nav-group-title">{group}</div>
              {PAGES.filter((p) => (pages as readonly string[]).includes(p.slug)).map((p) => (
                <Link
                  key={p.slug}
                  to={pagePath(p.slug)}
                  onNavigate={(to) => {
                    setMenu(false);
                    onNavigate(to);
                  }}
                  className={`gd-nav-link${p === page ? " active" : ""}`}
                  aria-current={p === page ? "page" : undefined}
                >
                  {p.title}
                  {p.time && <small>{p.time}</small>}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <main className="gd-main" id="gd-content">
          <div className="gd-eyebrow">{page.group}{page.time ? ` · ${page.time}` : ""}</div>
          <h1 className="gd-h1">{page.title}</h1>
          <p className="gd-lead">{page.summary}</p>
          <div className="gd-actions">
            <button type="button" onClick={() => copy(exportMarkdown(page))}>
              {copied ? <CheckIcon size={14} aria-hidden="true" /> : <CopyIcon size={14} aria-hidden="true" />}
              {copied ? "Copied" : "Copy page"}
            </button>
            <a href={markdownUrl} target="_blank" rel="noreferrer">
              <FileTextIcon size={14} aria-hidden="true" /> View as Markdown
            </a>
            <a href={`https://claude.ai/new?q=${question}`} target="_blank" rel="noreferrer">
              Open in Claude <ArrowSquareOutIcon size={12} aria-hidden="true" />
            </a>
            <a href={`https://chatgpt.com/?q=${question}`} target="_blank" rel="noreferrer">
              Open in ChatGPT <ArrowSquareOutIcon size={12} aria-hidden="true" />
            </a>
          </div>

          <Blocks key={page.slug} tokens={tokens} go={onNavigate} />

          <a
            className="gd-edit"
            href={`${REPO}/edit/main/apps/web/src/docs/pages/${page.slug}.md`}
            target="_blank"
            rel="noreferrer"
          >
            <PencilSimpleIcon size={14} aria-hidden="true" /> Edit this page on GitHub
          </a>
          <div className="gd-pager">
            {previous && (
              <Link to={pagePath(previous.slug)} onNavigate={onNavigate} className="gd-pager-link">
                <small>Previous</small>
                <span>← {previous.title}</span>
              </Link>
            )}
            {next && (
              <Link to={pagePath(next.slug)} onNavigate={onNavigate} className="gd-pager-link next">
                <small>Next</small>
                <span>{next.title} →</span>
              </Link>
            )}
          </div>
        </main>

        <aside className="gd-toc" aria-label="On this page">
          {headings.length > 0 && <div className="gd-toc-title">On this page</div>}
          {headings.map((h) => (
            <a key={h.id} href={`#${h.id}`} data-depth={h.depth} aria-current={h.id === reading ? "true" : undefined}>
              {h.text}
            </a>
          ))}
        </aside>
      </div>
    </div>
  );
}
