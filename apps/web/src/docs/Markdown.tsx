import { Fragment, useMemo, useState, type ReactNode } from "react";
import {
  ArrowSquareOutIcon,
  CheckIcon,
  CopyIcon,
  InfoIcon,
  LinkSimpleIcon,
  PlayIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import type { Token, Tokens } from "marked";
import { highlight } from "sugar-high";
import { Link } from "../routing/router";
import { DIAGRAMS } from "./diagrams";
import { RUNNERS, show } from "./runners";
import { readCards, readTokens, slugify } from "./source";

type Navigate = (to: string) => void;

export function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  return [
    copied,
    (text) => {
      navigator.clipboard.writeText(text).then(
        () => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        },
        () => undefined,
      );
    },
  ];
}

const unescape = (text: string) =>
  text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

function Inline({ tokens, go }: { tokens?: Token[]; go: Navigate }): ReactNode {
  return tokens?.map((token, i) => {
    switch (token.type) {
      case "strong":
        return <strong key={i}><Inline tokens={token.tokens} go={go} /></strong>;
      case "em":
        return <em key={i}><Inline tokens={token.tokens} go={go} /></em>;
      case "codespan":
        return <code key={i}>{unescape(token.text)}</code>;
      case "br":
        return <br key={i} />;
      case "link": {
        const { href } = token as Tokens.Link;
        const label = <Inline tokens={token.tokens} go={go} />;
        if (href.startsWith("/") && !/\.(md|txt)$/.test(href)) {
          return <Link key={i} to={href} onNavigate={go} className="gd-a">{label}</Link>;
        }
        if (href.startsWith("#")) return <a key={i} href={href} className="gd-a">{label}</a>;
        return (
          <a key={i} href={href} target="_blank" rel="noreferrer" className="gd-a">
            {label}
            <ArrowSquareOutIcon size={12} aria-hidden="true" />
          </a>
        );
      }
      default:
        return "tokens" in token && token.tokens ? (
          <Inline key={i} tokens={token.tokens} go={go} />
        ) : (
          <Fragment key={i}>{unescape("text" in token ? String(token.text) : token.raw)}</Fragment>
        );
    }
  });
}

const LANGUAGE = { ts: "TypeScript", js: "JavaScript", bash: "Terminal", json: "JSON", rust: "Rust", text: "Output" } as const;

const HIGHLIGHT = { ts: "typescript", js: "javascript", bash: "shell", json: "json", rust: "rust" } as const;

function Code({ token }: { token: Tokens.Code }) {
  const [lang = "text", ...rest] = (token.lang ?? "").split(" ");
  const runner: (() => Promise<unknown>) | undefined = RUNNERS[rest.find((r) => r.startsWith("run="))?.slice(4) ?? ""];
  const [copied, copy] = useCopied();
  const [result, setResult] = useState<{ text: string; failed?: boolean } | null>(null);
  const [running, setRunning] = useState(false);
  // sugar-high escapes the code it is given, and the code is ours.
  const html = useMemo(() => {
    const known = HIGHLIGHT[lang as keyof typeof HIGHLIGHT];
    return known ? highlight(token.text, { lang: known }) : null;
  }, [lang, token.text]);

  async function run() {
    if (!runner) return;
    setRunning(true);
    try {
      setResult({ text: show(await runner()) });
    } catch (error) {
      setResult({ text: error instanceof Error ? error.message : String(error), failed: true });
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="gd-code-wrap">
      <div className="gd-code-head">
        <span>{LANGUAGE[lang as keyof typeof LANGUAGE] ?? lang}</span>
        <span className="gd-code-tools">
          {runner !== undefined && (
            <button type="button" className="gd-copy-btn gd-run" disabled={running} onClick={() => void run()}>
              <PlayIcon size={12} weight="fill" aria-hidden="true" />
              {running ? "Running…" : "Run it live"}
            </button>
          )}
          <button type="button" className="gd-copy-btn" onClick={() => copy(token.text)}>
            {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
            {copied ? "Copied" : "Copy"}
          </button>
        </span>
      </div>
      <pre tabIndex={0}>
        {html ? <code dangerouslySetInnerHTML={{ __html: html }} /> : <code>{token.text}</code>}
      </pre>
      {result && (
        <div className="gd-result" role="status" data-failed={result.failed || undefined}>
          <span>{result.failed ? "Couldn’t read the network" : "Live from Stellar testnet"}</span>
          <pre tabIndex={0}>{result.text}</pre>
        </div>
      )}
    </div>
  );
}

const tabOf = (token: Token) =>
  token.type === "code" ? /(?:^| )tab=(\S+)/.exec((token as Tokens.Code).lang ?? "")?.[1] : undefined;

function Tabs({ tokens }: { tokens: Tokens.Code[] }) {
  const [active, setActive] = useState(0);
  return (
    <div className="gd-tabs">
      <div className="gd-tab-bar" role="tablist">
        {tokens.map((t, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={i === active}
            className={`gd-tab-btn${i === active ? " active" : ""}`}
            onClick={() => setActive(i)}
          >
            {tabOf(t)?.replace(/-/g, " ")}
          </button>
        ))}
      </div>
      <div className="gd-tab-panel" role="tabpanel">
        <Code key={active} token={tokens[active]} />
      </div>
    </div>
  );
}

function Note({ token, go }: { token: Tokens.Blockquote; go: Navigate }) {
  const kind = /^\[!(NOTE|WARNING)\]/.exec(token.text)?.[1];
  const tokens = kind ? readTokens(token.text.replace(/^\[!\w+\]\s*/, "")) : token.tokens;
  const Icon = kind === "WARNING" ? WarningIcon : InfoIcon;
  return (
    <aside className={`gd-callout${kind === "WARNING" ? " danger" : ""}`}>
      <Icon size={17} aria-hidden="true" />
      <div><Blocks tokens={tokens} go={go} /></div>
    </aside>
  );
}

function Block({ token, go }: { token: Token; go: Navigate }): ReactNode {
  switch (token.type) {
    case "heading": {
      const { depth, text, tokens } = token as Tokens.Heading;
      const id = slugify(text);
      const Tag = depth <= 2 ? "h2" : "h3";
      return (
        <Tag id={id} className={depth <= 2 ? "gd-h2" : "gd-h3"}>
          <Inline tokens={tokens} go={go} />
          <a href={`#${id}`} className="gd-anchor" aria-label="Link to this section">
            <LinkSimpleIcon size={15} aria-hidden="true" />
          </a>
        </Tag>
      );
    }
    case "paragraph":
      return <p className="gd-p"><Inline tokens={token.tokens} go={go} /></p>;
    case "text":
      return <Inline tokens={token.tokens ?? [token]} go={go} />;
    case "list": {
      const { ordered, items } = token as Tokens.List;
      const Tag = ordered ? "ol" : "ul";
      return (
        <Tag className={ordered ? "gd-steps" : "gd-list"}>
          {items.map((item, i) => (
            <li key={i}><Blocks tokens={item.tokens} go={go} /></li>
          ))}
        </Tag>
      );
    }
    case "table": {
      const { header, rows } = token as Tokens.Table;
      return (
        <div className="gd-table-wrap" tabIndex={0}>
          <table className="gd-table">
            <thead>
              <tr>{header.map((cell, i) => <th key={i}><Inline tokens={cell.tokens} go={go} /></th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>{row.map((cell, j) => <td key={j}><Inline tokens={cell.tokens} go={go} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "blockquote":
      return <Note token={token as Tokens.Blockquote} go={go} />;
    case "code": {
      const code = token as Tokens.Code;
      if (code.lang === "cards") {
        return (
          <div className="gd-cards">
            {readCards(code.text).map((card) => (
              <Link key={card.to} to={card.to} onNavigate={go} className="gd-card">
                {card.note && <small>{card.note}</small>}
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </Link>
            ))}
          </div>
        );
      }
      const drawing = DIAGRAMS[/^diagram (\S+)/.exec(code.lang ?? "")?.[1] ?? ""];
      if (drawing) {
        return (
          <figure className="gd-diagram">
            {drawing}
            <figcaption><Blocks tokens={readTokens(code.text)} go={go} /></figcaption>
          </figure>
        );
      }
      return <Code token={code} />;
    }
    default:
      return null;
  }
}

export function Blocks({ tokens, go }: { tokens: Token[]; go: Navigate }): ReactNode {
  const out: ReactNode[] = [];
  const real = tokens.filter((t) => t.type !== "space");
  for (let i = 0; i < real.length; i += 1) {
    if (!tabOf(real[i])) {
      out.push(<Block key={i} token={real[i]} go={go} />);
      continue;
    }
    const start = i;
    while (i + 1 < real.length && tabOf(real[i + 1])) i += 1;
    out.push(<Tabs key={start} tokens={real.slice(start, i + 1) as Tokens.Code[]} />);
  }
  return out;
}
