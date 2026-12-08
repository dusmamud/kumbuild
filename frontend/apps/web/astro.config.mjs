import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Kumbuild public site — kumbuild.com
// Astro + React islands. Light theme ONLY (THEME.md). i18n: en-US default
// (no URL prefix), hi -> /hi/, bn -> /bn/, as -> /as/.

// --- Sitemap <lastmod> from git -------------------------------------------
// Each sitemap URL maps back to its source .astro file under src/pages, and
// <lastmod> is that file's last git commit date (YYYY-MM-DD, W3C format).
// NEVER stamp build/generation time on URLs — that gets the signal ignored.
// One `git log` call at config load builds the whole file -> date map, so
// there is no per-URL git spawn at build time. If git is unavailable (or a
// file is uncommitted / has no mappable source file), that URL simply gets
// no <lastmod> — the build never fails because of this.
function gitLastmodByFile() {
  const map = new Map();
  try {
    const out = execFileSync(
      "git",
      ["log", "--format=COMMIT %cI", "--name-only", "--", "src/pages"],
      { encoding: "utf8", cwd: fileURLToPath(new URL(".", import.meta.url)) },
    );
    let currentDate = "";
    for (const rawLine of out.split("\n")) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith("COMMIT ")) {
        // %cI is ISO 8601 (e.g. 2026-11-09T17:20:54+05:30); keep the date.
        currentDate = line.slice("COMMIT ".length, "COMMIT ".length + 10);
        continue;
      }
      // Rename entries look like "old/path => new/path" — keep the new path.
      const file = line.includes(" => ") ? line.split(" => ").pop() : line;
      // git log is newest-first, so the first date seen per file is its last
      // commit date.
      if (currentDate && file.endsWith(".astro") && !map.has(file)) {
        map.set(file, currentDate);
      }
    }
  } catch {
    // No git (or not a checkout): sitemap is built without <lastmod>.
  }
  return map;
}

const pageLastmod = gitLastmodByFile();

// Map a sitemap URL to its source .astro file (repo-root-relative path), or
// null when the URL has no single source page file. Locale variants map to
// their locale page file (e.g. /hi/about/ -> src/pages/hi/about.astro);
// dynamic routes map to their template (e.g. /blog/<slug>/ ->
// src/pages/blog/[slug].astro).
function sourceFileForUrl(url) {
  const segments = new URL(url).pathname.split("/").filter(Boolean);
  const locales = ["hi", "bn", "as"];
  let localePrefix = "";
  if (segments.length > 0 && locales.includes(segments[0])) {
    localePrefix = `${segments.shift()}/`;
  }
  let file = null;
  if (segments.length === 0) {
    file = "index.astro";
  } else if (segments.length === 1) {
    file = `${segments[0]}.astro`;
  } else if (
    segments.length === 2 &&
    ["blog", "services", "industries"].includes(segments[0])
  ) {
    file = `${segments[0]}/[slug].astro`;
  }
  if (!file) return null;
  return `frontend/apps/web/src/pages/${localePrefix}${file}`;
}

export default defineConfig({
  site: "https://kumbuild.com",
  integrations: [
    react(),
    sitemap({
      // Exclude: locale 404 pages (real directory routes, but error pages
      // don't belong in a sitemap) and ALL demo/preview/work copies — they
      // are noindexed showcase duplicates (SEO audit 2026-11-22: they were
      // 399 of 511 sitemap URLs). Only real content pages stay.
      filter: (page) =>
        !page.endsWith("/404/") &&
        !page.includes("/preview/") &&
        !page.includes("/work/") &&
        !page.includes("/demo/"),
      // Real per-page <lastmod> from the source file's last git commit date.
      // URLs with no mappable source file keep no <lastmod> (never guessed).
      serialize: (item) => {
        const source = sourceFileForUrl(item.url);
        const lastmod = source ? pageLastmod.get(source) : undefined;
        return lastmod ? { ...item, lastmod } : item;
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  i18n: {
    locales: [
      { path: "hi", codes: ["hi"] },
      { path: "bn", codes: ["bn"] },
      { path: "as", codes: ["as"] },
      { path: "en-US", codes: ["en-US", "en"] },
    ],
    defaultLocale: "en-US",
    routing: {
      prefixDefaultLocale: false,
    },
  },
});
