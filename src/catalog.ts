/** Creates the documentation catalog and reader navigation. */

import { lazySearch } from "./search/provider";
import { sectionMarkup, type CatalogSection } from "./sections";
export type { CatalogSection } from "./sections";
import { startReader } from "./reader";
import { renderLayout, type ReaderPage } from "./template";
import type { SearchSection } from "./search/index";

export interface CatalogPage {
  id: string;
  title: string;
  group: string;
  summary: string;
  keywords?: string;
  sections?: readonly CatalogSection[];
  outline?: readonly { slug: string; title: string; selector: string }[];
  mount?(host: HTMLElement): void | (() => void);
}

export function mountCatalog(host: HTMLElement, options: {
  title: string;
  logo?: string | { mask: string };
  pages: readonly CatalogPage[];
  aliases?: Record<string, string>;
  initialPage?: string;
}) {
  const entries = new Map(options.pages.map(page => [page.id, page]));
  const index: SearchSection[] = [];
  const groups = new Map<string, CatalogPage[]>();
  for (const page of options.pages) {
    const group = groups.get(page.group) ?? [];
    group.push(page);
    groups.set(page.group, group);
  }
  const pages: ReaderPage[] = [...groups.values()].flat().map(({ id, group, title, summary, keywords, sections, outline }) => {
    const route = "#" + id;
    index.push({ page: title, title, url: route, text: summary, code: keywords ?? "", path: [group] });
    const headings: ReaderPage["headings"] = (outline ?? []).map(({ slug, title }) =>
      ({ id: id + "/" + slug, title, level: 2 }));
    const html = sections?.map(section => {
      const slug = section.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const anchor = id + "/" + slug;
      headings.push({ title: section.title, id: anchor, level: 2 });
      index.push({ page: title, title: section.title, url: "#" + anchor, text: section.text,
        code: section.code ?? "", path: [group, title] });
      return sectionMarkup(section, anchor);
    }).join("") ?? '<div class="live-example" data-example="preview"></div>';
    return { id, route, title, html, headings, meta: { description: summary },
      group: { id: group, label: group, collapsed: false } };
  });
  if (!pages.length) throw Error("A documentation catalog needs at least one page.");
  const config = { title: options.title, base: location.pathname, logo: typeof options.logo === "string" ? options.logo : options.logo?.mask };
  const initial = pages.find(page => page.id === options.initialPage) ?? pages[0];
  function currentPage() {
    const id = location.hash.slice(1).split("/")[0];
    return pages.find(page => page.id === (options.aliases?.[id] ?? id)) ?? initial;
  }
  let current = currentPage();
  host.innerHTML = renderLayout(current, pages, config, false).markup;
  if (typeof options.logo === "object") {
    for (const image of host.querySelectorAll<HTMLImageElement>(".mast .mark img")) {
      const mask = document.createElement("span");
      mask.className = "docs-logo-mask";
      mask.style.maskImage = "url(" + JSON.stringify(image.src) + ")";
      image.replaceWith(mask);
    }
  }
  const reader = startReader({
    mount(element, id) {
      const page = entries.get(id);
      const cleanup = page?.mount?.(element);
      for (const { slug, selector } of page?.outline ?? []) {
        const section = selector === ":scope" ? element : element.querySelector<HTMLElement>(selector);
        if (!section) continue;
        section.id = id + "/" + slug;
        section.tabIndex = -1;
      }
      return cleanup;
    },
    search: lazySearch(async () => {
      const { buildSearchIndex, readSearchIndex } = await import("./search/index");
      return readSearchIndex(JSON.parse(buildSearchIndex(index)));
    }),
  });
  function navigate() {
    if (location.hash === "#article") return;
    const page = currentPage();
    if (page !== current) {
      current = page;
      const { markup, state } = renderLayout(page, pages, config, false, true);
      const template = document.createElement("template");
      template.innerHTML = markup;
      reader.renderPage(template.content, state);
    }
    document.title = current.title + " · " + options.title;
    const target = document.getElementById(location.hash.slice(1));
    if (target && current.headings.some(heading => heading.id === target.id)) {
      target.focus({ preventScroll: true });
      target.scrollIntoView();
    } else window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", navigate);
  navigate();
}
