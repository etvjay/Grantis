import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { NAV, exportIndex, exportMarkdown, parsePage } from "./src/docs/source";

const read = (slug: string) =>
  parsePage(slug, readFileSync(new URL(`./src/docs/pages/${slug}.md`, import.meta.url), "utf8"));

function files(): Record<string, string> {
  const pages = NAV.flatMap((g) => g.pages.map(read));
  return {
    "llms.txt": exportIndex(pages),
    "llms-full.txt": pages.map(exportMarkdown).join("\n---\n\n"),
    ...Object.fromEntries(pages.map((p) => [`docs/${p.slug}.md`, exportMarkdown(p)])),
  };
}

/** Publishes each docs page as Markdown, plus llms.txt, from the same source the site renders. */
export function docsPlugin(): Plugin {
  return {
    name: "grantis-docs",
    generateBundle() {
      for (const [fileName, source] of Object.entries(files())) {
        this.emitFile({ type: "asset", fileName, source });
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url ?? "").split("?")[0].slice(1);
        if (!/^(llms(-full)?\.txt|docs\/[\w-]+\.md)$/.test(name)) return next();
        const file = files()[name];
        if (!file) return next();
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.end(file);
      });
    },
  };
}
