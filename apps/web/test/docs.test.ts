import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import type { Tokens } from "marked";
import {
  MOVED,
  NAV,
  buildSearch,
  exportIndex,
  exportMarkdown,
  headingsOf,
  parsePage,
  readCards,
  readTokens,
  search,
} from "../src/docs/source.ts";

const root = new URL("../", import.meta.url);
const folder = new URL("src/docs/pages/", root);
const slugs: string[] = NAV.flatMap((g) => [...g.pages]);
const pages = slugs.map((slug) => parsePage(slug, readFileSync(new URL(`${slug}.md`, folder), "utf8")));
const codeIn = (body: string) => readTokens(body).filter((t): t is Tokens.Code => t.type === "code");

test("every docs file is in the sidebar once, and every old address leads somewhere", () => {
  assert.deepEqual(readdirSync(folder).sort(), slugs.map((s) => `${s}.md`).sort());
  for (const target of Object.values(MOVED)) assert.ok(slugs.includes(target), target);
});

test("every link to another docs page lands on a real page and section", () => {
  const sections = new Map(pages.map((p) => [p.slug, headingsOf(readTokens(p.body)).map((h) => h.id)]));
  for (const page of pages) {
    const ids = sections.get(page.slug) ?? [];
    assert.equal(new Set(ids).size, ids.length, `${page.slug} has two headings with the same address`);
    const cards = codeIn(page.body).filter((c) => c.lang === "cards").flatMap((c) => readCards(c.text));
    const links = [...page.body.matchAll(/\]\(((?:\/docs|#)[^)\s]*)\)/g)].map((m) => m[1]);
    for (const link of [...links, ...cards.map((c) => c.to)]) {
      const [path, hash] = link.split("#");
      const slug = path === "" ? page.slug : path.replace(/^\/docs\/?/, "") || "overview";
      assert.ok(slugs.includes(slug), `${page.slug} links to ${link}, which isn't a page`);
      if (hash) assert.ok(sections.get(slug)?.includes(hash), `${page.slug} links to ${link}, which isn't a section`);
    }
  }
});

test("every TypeScript example compiles against the SDK", () => {
  // The examples on a page build on each other, so a page is checked as one file.
  const sources = new Map<string, string>();
  for (const page of pages) {
    const code = codeIn(page.body).filter((c) => /^ts\b/.test(c.lang ?? "")).map((c) => c.text);
    if (code.length) sources.set(fileURLToPath(new URL(`src/__docs_${page.slug}.ts`, root)), `${code.join("\n\n")}\nexport {};`);
  }
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists, readFile } = host;
  host.fileExists = (name) => sources.has(name) || fileExists(name);
  host.readFile = (name) => sources.get(name) ?? readFile(name);
  host.getSourceFile = (name, version, ...rest) =>
    sources.has(name) ? ts.createSourceFile(name, sources.get(name)!, version) : getSourceFile(name, version, ...rest);
  const problems = ts
    .getPreEmitDiagnostics(ts.createProgram([...sources.keys()], options, host))
    .map((d) => {
      const line = d.file && d.start !== undefined ? d.file.text.slice(0, d.start).split("\n").length : 0;
      const near = d.file?.text.split("\n")[line - 1]?.trim();
      return `${d.file?.fileName.replace(/.*__docs_/, "")}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")} near "${near}"`;
    });
  assert.deepEqual(problems, []);
});

test("the quickstart shows the script we actually run", () => {
  const script = readFileSync(new URL("../../examples/first-order.mjs", root), "utf8").trim();
  const quickstart = pages.find((p) => p.slug === "quickstart");
  assert.ok(quickstart && codeIn(quickstart.body).some((c) => c.text.trim() === script));
});

test("search finds the right section, and needs every word to match", () => {
  const index = buildSearch(pages);
  assert.equal(search(index, "refund expired")[0]?.slug !== undefined, true);
  assert.equal(search(index, "trustline")[0]?.slug.length > 0, true);
  assert.ok(search(index, "daily limit").some((r) => r.slug === "team" || r.slug === "how-it-works"));
  assert.ok(search(index, "getRefund").some((r) => r.slug === "sdk" && r.anchor === "getrefund"));
  assert.deepEqual(search(index, "refund zebra"), []);
});

test("the Markdown versions stand on their own", () => {
  for (const page of pages) {
    const text = exportMarkdown(page);
    assert.ok(text.startsWith(`# ${page.title}\n`));
    assert.doesNotMatch(text, /```(cards|diagram)/, `${page.slug} still has a block only our site can draw`);
    assert.doesNotMatch(text, /\]\(\//, `${page.slug} has a link that only works on our site`);
  }
  const index = exportIndex(pages);
  for (const slug of slugs) assert.ok(index.includes(`/docs/${slug}.md`), slug);
});
