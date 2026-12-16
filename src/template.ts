/** Renders documentation pages and reader layouts. */

import { resolveLayout } from "./settings";
import type { Layout, DocsConfig } from "./config";

export interface ReaderPage {
  id: string;
  title: string;
  route: string;
  meta: { description?: string; icon?: string; layout?: Partial<Layout> };
  html: string;
  headings: { id: string; title: string; level: number }[];
  group: { id: string; label: string; collapsed: boolean };
}

export const escapeHtml = (value: unknown) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const e = escapeHtml;

const appearanceIcon =
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11"/><circle cx="10" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>' +
  "</svg>";
const hidden = (v: unknown) => (v ? "" : " hidden");
export function renderLayout(
  page: ReaderPage,
  pages: ReaderPage[],
  c: DocsConfig,
  workbench: boolean,
  articleOnly = false,
) {
  const recipe = c.recipe ?? "manual",
    site = c.layout || {},
    overrides = page.meta.layout || {};
  const layout = resolveLayout(site, overrides),
    base = c.base!,
    title = e(c.title);
  const home = pages[0].route.startsWith("#") ? pages[0].route : base;
  const pageLink = (p: ReaderPage) =>
    '<a href="' +
    e(p.route) +
    '" data-page-id="' +
    e(p.id) +
    '" ' +
    (page === p ? 'aria-current="page"' : "") +
    '>' +
    (c.navigationIcons === true ? '<span class="nav-glyph" data-icon="' +
      e(p.meta.icon ?? "DocumentIcon") + '"></span>' : '') +
    e(p.id === "index" && p.title === c.title ? "Overview" : p.title) +
    "</a>";
  const sections = new Map<string, ReaderPage[]>();
  if (!articleOnly) for (const item of pages) {
    const group = sections.get(item.group.id) ?? [];
    group.push(item);
    sections.set(item.group.id, group);
  }
  const nav = [...sections.values()]
    .map((items) => {
      const group = items[0].group;
      const open = !group.collapsed || group.id === page.group.id;
      return (
        '<details data-group="' +
        e(group.id) +
        '" data-expanded="' +
        !group.collapsed +
        '"' +
        (open ? " open" : "") +
        "><summary>" +
        e(group.label) +
        "</summary>" +
        items.map(pageLink).join("") +
        "</details>"
      );
    })
    .join("");
  const contents = page.headings
    .map(
      (h) =>
        '<a href="#' +
        e(h.id) +
        '" data-level="' +
        h.level +
        '">' +
        e(h.title) +
        "</a>",
    )
    .join("");
  const outlineDisclosure = (open: boolean) =>
    "<details data-docs-outline" +
    (open ? " open" : "") +
    '><summary>On this page</summary><nav aria-label="On this page">' +
    contents +
    "</nav></details>";
  const appearance = workbench
    ? '<button id="appearance-trigger" aria-controls="workbench" aria-expanded="false">' +
      appearanceIcon +
      "<span>Appearance</span></button>"
    : "";
  const searchButton = (compact = false) =>
    `<button class="search-trigger search-trigger--${compact ? "compact" : "full"}" type="button" aria-label="Search docs">${compact ? "" : '<span>Search docs</span><kbd aria-hidden="true">Ctrl K</kbd>'}</button>`;
  const searchAt = layout.search;
  const headerLinks = (c.headerLinks ?? []).map(({ label, href }) =>
    `<a class="topbar-link ui-standard-button" href="${e(href)}">${e(label)}</a>`
  ).join("");
  const state = {
    base,
    title: c.title,
    recipe,
    site,
    pageLayout: overrides,
    accent: c.theme?.accent,
    fontSize: c.theme?.fontSize,
    stylesheet: c.theme?.stylesheet,
    search: c.search !== false,
    pageId: page.id,
    hasHeadings: !!contents,
  };
  const position = pages.indexOf(page);
  const turn = (p: ReaderPage | undefined, next: boolean) =>
    p
      ? `<a class="turn" rel="${next ? "next" : "prev"}" href="${e(p.route)}"><span class="turn-content"><span class="turn-icon" aria-hidden="true">${next ? "›" : "‹"}</span><span class="turn-label"><small>${next ? "Next" : "Previous"}</small><strong>${e(p.title)}</strong></span></span></a>`
      : "";
  const part = (name: keyof typeof layout) =>
    ' data-region="' + name + '"' + hidden(layout[name]);
  const outline = layout.outline && !!contents;
  const homeIcon = pages.find((p) => p.id === "index")?.meta.icon;
  const mark = c.logo
    ? `<span class="mark" aria-hidden="true"><img src="${e(c.logo)}" alt=""></span>`
    : `<span class="mark" data-icon="${e(homeIcon ?? "DocumentIcon")}" data-initial="${e(c.title?.slice(0, 1) || "D")}" aria-hidden="true"></span>`;
  const article = `<main id="article" tabindex="-1"><nav class="crumb" aria-label="Breadcrumbs"${part("breadcrumbs")}><a href="${e(home)}">Docs</a><span aria-hidden="true">/</span><span aria-current="page">${e(page.title)}</span></nav>
<header class="article-head"><h1>${e(page.title)}</h1>${page.meta.description ? '<p class="lead">' + e(page.meta.description) + "</p>" : ""}</header>
<div class="section-links" data-outline${hidden(outline)}>${outlineDisclosure(true)}</div>
<div class="inline-outline" data-outline${hidden(outline)}>${outlineDisclosure(false)}</div>
<article>${page.html}</article><nav class="pagination" aria-label="More pages"${part("pagination")}>${turn(pages[position - 1], false)}${turn(pages[position + 1], true)}</nav></main>
<aside class="outline" data-outline${hidden(outline)}><div class="side-inner">${outlineDisclosure(true)}</div></aside>`;
  const markup = articleOnly ? article : `<div id="reader" data-sidebar="${layout.sidebar}" data-outline="${outline}"><a class="skip" href="#article">Skip to article</a>
<div class="mast docs-header"><div class="mast-inner docs-header-inner"><button id="docs-menu" class="app-hamburger-button" type="button" aria-label="Documentation menu" aria-expanded="false" aria-controls="docs-nav"${hidden(layout.sidebar)}>${c.logo || homeIcon ? mark : ""}</button><header class="topbar"${part("header")}><a class="brand" href="${e(home)}"><span class="brand-home-mark"${hidden(!layout.sidebar)}>${mark}</span><span class="brand-title">${title}</span></a><div class="top-actions">${headerLinks}<span data-search="header"${hidden(c.search !== false && searchAt === "header")}>${searchButton()}${searchButton(true)}</span><span class="theme-switch" data-region="themeSwitch"${hidden(layout.themeSwitch)}></span></div></header>${appearance}</div></div>
<div class="shell"><aside id="docs-nav" class="docs-sidebar"${part("sidebar")}><div class="side-inner"><span data-search="sidebar"${hidden(c.search !== false && searchAt === "sidebar")}>${searchButton()}</span><nav class="docs-nav-fallback" aria-label="Documentation">${nav}</nav></div></aside>
${article}</div>
${workbench ? '<aside id="workbench" aria-label="Appearance" hidden></aside>' : ""}
</div><script id="docs-state" type="application/json">${JSON.stringify(state).replaceAll("<", "\\u003c")}</script>`;
  return { markup, state };
}

export function render(
  page: ReaderPage & { examples: Set<string> },
  pages: ReaderPage[],
  c: DocsConfig,
  workbench: boolean,
  assets: Set<string>,
) {
  const { markup, state: { recipe, base } } = renderLayout(page, pages, c, workbench);
  const title = e(c.title);
  const themeStyle = [
    c.theme?.accent && "--accent-color:" + c.theme.accent,
    c.theme?.fontSize && "--font-size:" + c.theme.fontSize,
  ]
    .filter(Boolean)
    .join(";");
  const modeKey = JSON.stringify("docs:" + base + ":mode").replaceAll("<", "\\u003c");
  const firstPaintTheme = `{
  const root = document.documentElement;
  try {
    const mode = localStorage.getItem(${modeKey});
    if (mode === "light" || mode === "dark") root.dataset.mode = mode;
  } catch {}
  if (root.dataset.mode === "light" ||
      (root.dataset.mode === "system" && !matchMedia("(prefers-color-scheme: dark)").matches)) {
    root.classList.add("light-theme");
  }
}`;
  return `<!doctype html><html lang="en" data-mode="system" data-recipe="${recipe}"${themeStyle ? ' style="' + e(themeStyle) + '"' : ""}><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><script>${firstPaintTheme}</script><meta name="description" content="${e(page.meta.description || page.title)}"><title>${e(page.title)} · ${title}</title><link rel="stylesheet" href="${base}assets/reader.css">${assets.has("assets/site-theme.css") ? '<link rel="stylesheet" href="' + base + 'assets/site-theme.css">' : ""}<link rel="icon" href="data:,"></head>
<body>${Array.from(page.examples)
    .filter((key) => assets.has("assets/example-" + key + ".css"))
    .map(
      (key) =>
        '<link rel="stylesheet" data-example-style href="' +
        base +
        "assets/example-" +
        key +
        '.css">',
    )
    .join(
      "",
    )}<noscript><style>@media(max-width:760px){.docs-sidebar:not([hidden]){display:block;width:auto;padding:var(--docs-nav-pad,var(--panel-padding))}.docs-sidebar .side-inner{margin:0}}#docs-menu,.search-trigger,#appearance-trigger{display:none!important}</style></noscript>${markup}
<script type="module" src="${base}assets/reader.js"></script>${workbench ? '<script type="module" src="' + base + 'assets/workbench.js"></script>' : ""}
</body></html>`;
}
