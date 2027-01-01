import { lexer, type Token, type Tokens } from "marked";

/** Order of the sidebar. Every name is a file in ./pages. */
export const NAV = [
  { group: "Start here", pages: ["overview", "try-it"] },
  { group: "For studios", pages: ["sell-a-place", "names", "team", "classes", "door"] },
  { group: "For buyers", pages: ["buy-a-place", "your-id"] },
  { group: "How it works", pages: ["how-it-works", "passes", "signed-receipts", "cross-chain"] },
  { group: "Build with it", pages: ["studio-sdk", "studio-contract", "addresses", "api"] },
  { group: "Plain escrow", pages: ["quickstart", "add-to-your-app", "check-a-pass", "other-chains", "refunds", "sdk", "escrow-contract", "cross-chain-contract", "errors"] },
  { group: "Safety and help", pages: ["status", "privacy", "troubleshooting", "glossary"] },
  { group: "Beyond the app", pages: ["experiments", "evidence"] },
] as const;

/** Addresses people may have saved from the old docs. */
export const MOVED: Readonly<Record<string, string>> = {
  introduction: "overview",
  architecture: "how-it-works",
  paths: "evidence",
  proofs: "experiments",
  contracts: "addresses",
};

export const SITE = "https://usegrantis.vercel.app";
export const REPO = "https://github.com/etvjay/Grantis";

export interface DocPage {
  slug: string;
  group: string;
  title: string;
  summary: string;
  /** How long until the reader has something to show for it. */
  time?: string;
  body: string;
}

export interface Heading {
  id: string;
  text: string;
  depth: number;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`’'".,:?!()]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function parsePage(slug: string, raw: string): DocPage {
  const [, head = "", body = ""] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw) ?? [];
  const meta = Object.fromEntries(
    head.split("\n").map((line) => {
      const at = line.indexOf(":");
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
    }),
  );
  if (!meta.title || !meta.summary) throw new Error(`docs/pages/${slug}.md needs a title and a summary.`);
  const group = NAV.find((g) => (g.pages as readonly string[]).includes(slug))?.group ?? "";
  return { slug, group, title: meta.title, summary: meta.summary, time: meta.time, body: body.trim() };
}

export const pagePath = (slug: string) => (slug === "overview" ? "/docs" : `/docs/${slug}`);

export const readTokens = (body: string): Token[] => lexer(body);

export function headingsOf(tokens: Token[]): Heading[] {
  return tokens
    .filter((t): t is Tokens.Heading => t.type === "heading" && t.depth <= 3)
    .map((t) => ({ id: slugify(t.text), text: t.text.replace(/`/g, ""), depth: t.depth }));
}

export interface Card {
  title: string;
  text: string;
  to: string;
  note?: string;
}

/** One card per line: title | text | link | note. */
export function readCards(text: string): Card[] {
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [title, body, to, note] = line.split("|").map((part) => part.trim());
      return { title, text: body, to, note };
    });
}

/** The page as plain Markdown, for copying, for AI tools and for anyone without a browser. */
export function exportMarkdown(page: DocPage): string {
  const body = page.body
    .replace(/```cards\n([\s\S]*?)```/g, (_, text: string) =>
      readCards(text)
        .map((c) => `- [${c.title}](${c.to}): ${c.text}${c.note ? ` (${c.note})` : ""}`)
        .join("\n"),
    )
    .replace(/```diagram \S+\n([\s\S]*?)```/g, (_, text: string) => text.trim())
    .replace(/^```(\w+) .*$/gm, "```$1")
    .replace(/\]\((\/docs[^)\s]*)\)/g, (_, path: string) => {
      const [route, hash] = path.split("#");
      const slug = route.replace(/^\/docs\/?/, "") || "overview";
      return `](${SITE}/docs/${slug}.md${hash ? `#${hash}` : ""})`;
    })
    .replace(/\]\((\/[^)\s]*)\)/g, `](${SITE}$1)`);
  return `# ${page.title}\n\n> ${page.summary}\n\n${body}\n`;
}

export function exportIndex(pages: DocPage[]): string {
  const groups = NAV.map(({ group }) => {
    const links = pages
      .filter((p) => p.group === group)
      .map((p) => `- [${p.title}](${SITE}/docs/${p.slug}.md): ${p.summary}`);
    return `## ${group}\n\n${links.join("\n")}`;
  });
  return `# Grantis

> Grantis is a checkout for places that need a yes: workshops, cohorts and paid communities. The buyer's USDC waits in an escrow contract on Stellar until the studio approves. Approval pays the studio and starts a 30-day pass together. A decline, or 24 hours of silence, sends the money back.

Everything here runs on test networks with test money. The contracts have not been audited. The TypeScript package is \`@grantis-stellar/sdk\`, and escrow lives in \`@grantis-stellar/sdk/escrow\`. The whole of these docs in one file: ${SITE}/llms-full.txt

${groups.join("\n\n")}
`;
}

export interface SearchEntry {
  slug: string;
  page: string;
  group: string;
  heading: string;
  anchor: string;
  text: string;
}

const plain = (markdown: string) =>
  markdown
    .replace(/```\w*[^\n]*\n?/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_>|#]/g, " ")
    .replace(/-{3,}/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** One entry per heading, so a result lands on the paragraph and not just the page. */
export function buildSearch(pages: DocPage[]): SearchEntry[] {
  return pages.flatMap((page) => {
    const entries: SearchEntry[] = [];
    let current = { heading: page.title, anchor: "", parts: [page.summary] };
    const close = () =>
      entries.push({
        slug: page.slug,
        page: page.title,
        group: page.group,
        heading: current.heading,
        anchor: current.anchor,
        text: plain(current.parts.join("\n")),
      });
    for (const token of readTokens(page.body)) {
      if (token.type === "heading") {
        close();
        const text = (token as Tokens.Heading).text;
        current = { heading: plain(text), anchor: slugify(text), parts: [] };
      } else current.parts.push(token.raw);
    }
    close();
    return entries;
  });
}

/** Every word must appear. Titles count for more than headings, and headings more than text. */
export function search(entries: SearchEntry[], query: string, limit = 8): SearchEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return entries
    .map((entry) => {
      const page = entry.page.toLowerCase();
      const heading = entry.heading.toLowerCase();
      const text = entry.text.toLowerCase();
      let score = 0;
      for (const word of words) {
        const hit =
          (heading.includes(word) ? 6 : 0) +
          (entry.anchor === "" && page.includes(word) ? 8 : 0) +
          (page.includes(word) ? 1 : 0) +
          (text.includes(word) ? 2 : 0);
        if (!hit) return { entry, score: 0 };
        score += hit;
      }
      return { entry, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.entry);
}

export function snippet(text: string, query: string, length = 120): string {
  const word = query.toLowerCase().split(/\s+/).find((w) => w && text.toLowerCase().includes(w));
  const at = word ? Math.max(0, text.toLowerCase().indexOf(word) - 36) : 0;
  const start = at === 0 ? 0 : text.indexOf(" ", at) + 1;
  const cut = text.slice(start, start + length);
  return `${start > 0 ? "…" : ""}${cut}${start + length < text.length ? "…" : ""}`;
}
