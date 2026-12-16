/** Starts the documentation reader and manages its state. */

import { createContentTransition } from "@fae-suite/ui/content-transition";
import { createPanelHintMessage } from "@fae-suite/ui/panel-hint-message";
import type { HintSettings } from "@fae-suite/ui";
import { createAccordion } from "@fae-suite/ui/accordion";
import { createBreadcrumbs } from "@fae-suite/ui/breadcrumbs";
import { createLink } from "@fae-suite/ui/link";
import { createToolbarButton } from "@fae-suite/ui/toolbar-button";
import { createSurfaceIconButton } from "@fae-suite/ui/surface-icon-button";
import { attachTypeTable } from "@fae-suite/ui/type-table";
import { createIcon } from "@fae-suite/ui/icon";
import { createSidebarNavigation } from "@fae-suite/ui/sidebar-navigation";
import { attachDocumentScrollArea, attachScrollArea } from "@fae-suite/core/scroll";
import { resolveLayout, icons } from "./settings";
import type { SearchProvider } from "./search/index";
import { frameworkKeys, frameworks } from "./frameworks";
import { snippetTitle } from "./codeLanguage";
import { createDocsTheme } from "./theme";
import { createDocsMenu } from "./menu";
import { attachOutline } from "./outline";
import { routePages } from "./routing";
import { createStaticSearchProvider } from "./search/provider";
import { mountDocsSearch } from "./search/launcher";

export { routePages, createStaticSearchProvider };

export interface CatalogReader {
  search: SearchProvider;
  mount(host: HTMLElement, id: string): void | (() => void);
}

export function startReader(catalog?: CatalogReader) {
  const state = JSON.parse(
    document.getElementById("docs-state")!.textContent!,
  );
  const root = document.getElementById("reader")!;
  const themeRoot = document.documentElement;
  const prefKey = "docs:" + state.base + ":preview";
  const stopPageScroll = attachDocumentScrollArea(document);
  const readCode = (element: HTMLElement) => ({
    code: (element.textContent ?? "").replace(/\r?\n$/, ""),
    language: [...element.classList].find(name => name.startsWith("language-"))?.slice(9),
  });

  for (const fallback of root.querySelectorAll<HTMLButtonElement>(
    "#appearance-trigger, .search-trigger",
  )) {
    const host = document.createElement("div");
    const content = document.createDocumentFragment();
    content.append(...fallback.childNodes);
    const settings = { className: fallback.className, content };
    if (fallback.classList.contains("search-trigger--compact")) {
      const label = fallback.getAttribute("aria-label")!;
      createSurfaceIconButton(host, { ...settings, label, tooltip: label });
    } else createToolbarButton(host, settings);
    const button = host.firstElementChild as HTMLButtonElement;
    if (fallback.classList.contains("search-trigger")) {
      createIcon(button, { name: "SearchIcon" });
      button.prepend(button.lastElementChild!);
    }
    for (const { name, value } of fallback.attributes)
      if (name !== "class") button.setAttribute(name, value);
    fallback.replaceWith(button);
  }
  for (const link of root.querySelectorAll<HTMLAnchorElement>(".topbar-link")) {
    const host = document.createElement("div");
    createLink(host, {
      className: link.className,
      label: link.textContent!,
      href: link.getAttribute("href")!,
      variant: "quiet",
      underline: "none",
    });
    link.replaceWith(host.firstElementChild!);
  }

  function prefs() {
    try {
      return document.getElementById("workbench")
        ? JSON.parse(sessionStorage.getItem(prefKey) || "{}")
        : {};
    } catch {
      return {};
    }
  }
  function savePrefs(v: Record<string, unknown>) {
    sessionStorage.setItem(prefKey, JSON.stringify(v));
    apply();
  }
  const fallbackNav = root.querySelector<HTMLElement>(".docs-nav-fallback")!;
  const readItem = (link: HTMLAnchorElement) => {
    const icon = link.querySelector<HTMLElement>("[data-icon]");
    if (icon) icon.dataset.pageId = link.dataset.pageId;
    return {
      id: link.dataset.pageId!,
      label: link.textContent!.trim(),
      href: link.getAttribute("href")!,
      icon: icon ?? undefined,
    };
  };
  const groups = [...fallbackNav.querySelectorAll("details")].map((group) => ({
    id: group.dataset.group!,
    label: group.querySelector("summary")!.textContent!,
    defaultExpanded: group.dataset.expanded === "true",
    items: [...group.querySelectorAll("a")].map(readItem),
  }));
  const sidebarItems = groups.flatMap((group) => group.items);
  const navigationHost = document.createElement("div");
  navigationHost.className = "docs-navigation";
  fallbackNav.replaceWith(navigationHost);
  const navSettings = {
    ariaLabel: "Documentation",
    groups,
    showIcons: sidebarItems.some((item) => Boolean(item.icon)),
    showInitials: false,
    activeId: state.pageId,
    collapsible: false,
    resizable: false,
    mobilePlacement: "inherit" as const,
  };
  const sidebar = createSidebarNavigation(navigationHost, navSettings);
  const docIcons = new Map<HTMLElement, ReturnType<typeof createIcon>>();
  const menuFallback = document.getElementById("docs-menu")!;
  const menu = createDocsMenu(document.createElement("div"), {
    navigation: document.getElementById("docs-nav")!,
    logo: menuFallback.firstElementChild ?? undefined,
    onChange(open, mobile) {
      root.classList.toggle("nav-open", mobile && open);
      root.classList.toggle("nav-collapsed", !mobile && !open);
    },
  });
  menu.button.id = menuFallback.id;
  menuFallback.replaceWith(menu.button);
  const originalTheme = new Map<string, { value: string; priority: string }>();
  function previewTheme(key: string, value?: string) {
    const style = themeRoot.style;
    if (value) {
      if (!originalTheme.has(key))
        originalTheme.set(key, {
          value: style.getPropertyValue(key),
          priority: style.getPropertyPriority(key),
        });
      style.setProperty(key, value);
    } else if (originalTheme.has(key)) {
      const original = originalTheme.get(key)!;
      if (original.value)
        style.setProperty(key, original.value, original.priority);
      else style.removeProperty(key);
      originalTheme.delete(key);
    }
  }
  function apply() {
    const p = prefs(),
      recipe = p.recipe ?? state.recipe;
    const layout = resolveLayout(state.site, state.pageLayout, p.layout ?? {});
    document.documentElement.dataset.recipe = recipe;
    previewTheme("--font-size", p.fontSize);
    previewTheme("--accent-color", p.accent);
    for (const el of root.querySelectorAll<HTMLElement>("[data-region]"))
      el.hidden = !layout[el.dataset.region as keyof typeof layout];
    const place = state.search && layout.search;
    for (const el of root.querySelectorAll<HTMLElement>("[data-search]"))
      el.hidden = el.dataset.search !== place;
    for (const el of root.querySelectorAll<HTMLElement>("[data-outline]"))
      el.hidden = !(layout.outline && state.hasHeadings);
    menu.button.hidden = !layout.sidebar;
    root.querySelector<HTMLElement>(".brand-home-mark")!.hidden = layout.sidebar;
    root.dataset.sidebar = String(layout.sidebar);
    root.dataset.outline = String(layout.outline && state.hasHeadings);
    menu.sync();
    for (const el of root.querySelectorAll<HTMLElement>("[data-icon]")) {
      const name = (p.icons?.[el.dataset.pageId || ""] ||
        el.dataset.icon) as (typeof icons)[number];
      const opts = {
        name: icons.includes(name) ? name : ("DocumentIcon" as const),
      };
      const mounted = docIcons.get(el);
      if (mounted) mounted.update(opts);
      else docIcons.set(el, createIcon(el, opts));
    }
  }
  const theme = createDocsTheme(root.querySelector<HTMLElement>(".theme-switch")!, state.base);
  apply();
  const articleHost = document.querySelector<HTMLElement>("main#article")!;
  const motion = createContentTransition(articleHost, sidebarItems.map(item => item.id), "vertical");
  function syncPage() {
    motion.update(state.pageId);
    const selected = navigationHost.querySelector<HTMLElement>('[aria-current="page"]');
    if (!menu.mobile && selected) selected.scrollIntoView({ block: "nearest" });
    disposals.push(attachOutline(root, !!catalog));
  }
  const disposals: Array<() => void> = [];
  function unmountArticle() {
    for (const dispose of disposals.splice(0)) dispose();
  }
  function mountArticle() {
    const pending = new Map<Element, () => void>();
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer?.unobserve(entry.target);
        pending.get(entry.target)?.();
        pending.delete(entry.target);
      }
    }, { rootMargin: "300px" }) : undefined;
    disposals.push(() => { observer?.disconnect(); pending.clear(); });
    function lazyCodeBlock(target: HTMLElement, render: (create: typeof import("./code-block").createDocsCodeBlock) => () => void) {
      let active = true;
      let dispose: (() => void) | undefined;
      async function start() {
        try {
          const { createDocsCodeBlock } = await import("./code-block");
          if (active && target.isConnected) dispose = render(createDocsCodeBlock);
        } catch (error) { console.error(error); }
      }
      if (observer) {
        pending.set(target, start);
        observer.observe(target);
      } else void start();
      disposals.push(() => { active = false; dispose?.(); });
    }
    const outline = root.querySelector<HTMLElement>("aside.outline")!;
    disposals.push(attachScrollArea(outline, outline.querySelector(".side-inner")!, {
      axis: "y", observeContent: true,
    }));
    for (const frame of articleHost.querySelectorAll<HTMLElement>(".table-scroll")) {
      const viewport = frame.querySelector<HTMLElement>(".table-viewport");
      if (viewport) disposals.push(attachScrollArea(frame, viewport, { axis: "x", observeContent: true }));
      const types = frame.querySelector<HTMLTableElement>("table[data-docs-type-table]");
      if (types) attachTypeTable(types);
    }
    for (const callout of articleHost.querySelectorAll<HTMLElement>("[data-docs-callout]")) {
      const fallback = callout.firstElementChild!;
      const hint = createPanelHintMessage(callout, {
        content: fallback.querySelector<HTMLElement>(".docs-callout-content")!,
        tone: callout.dataset.docsCallout as HintSettings["tone"],
        announce: false,
      });
      fallback.remove();
      disposals.push(hint.dispose);
    }
    const trail = articleHost.querySelector<HTMLElement>("nav.crumb")!;
    const home = trail.querySelector("a")!;
    const current = trail.querySelector('[aria-current="page"]')!;
    const breadcrumbHost = document.createElement("div");
    const breadcrumbs = createBreadcrumbs(breadcrumbHost, {
      className: "crumb",
      items: [
        { label: home.textContent!, href: home.getAttribute("href")! },
        { label: current.textContent! },
      ],
    });
    const trailView = breadcrumbHost.firstElementChild as HTMLElement;
    trailView.dataset.region = trail.dataset.region;
    trailView.hidden = trail.hidden;
    trail.replaceWith(breadcrumbHost);
    disposals.push(breadcrumbs.dispose);

    for (const link of articleHost.querySelectorAll<HTMLAnchorElement>(
      ".pagination a.turn",
    )) {
      const host = document.createElement("div");
      const label = link.querySelector<HTMLElement>(".turn-content")!;
      const icon = label.querySelector<HTMLElement>(".turn-icon")!;
      const caption = label.querySelector("small")!.textContent;
      const title = label.querySelector("strong")!.textContent;
      icon.replaceChildren();
      const glyph = createIcon(icon, {
        name: link.rel === "next" ? "ChevronRightIcon" : "ChevronLeftIcon",
      });
      const navigation = createLink(host, {
        className: "turn",
        label,
        ariaLabel: `${caption} page: ${title}`,
        href: link.getAttribute("href")!,
        rel: link.rel,
        variant: "quiet",
        underline: "none",
      });
      link.replaceWith(host.firstElementChild!);
      disposals.push(glyph.dispose, navigation.dispose);
    }

    for (const fallback of root.querySelectorAll<HTMLDetailsElement>(
      "details[data-docs-outline]",
    )) {
      const host = document.createElement("div");
      fallback.replaceWith(host);
      const accordion = createAccordion(host, {
        summary: fallback.querySelector("summary")!.textContent!,
        content: fallback.querySelector("nav")!,
        defaultOpen: fallback.open,
        className: "docs-outline-accordion",
      });
      disposals.push(() => accordion.dispose());
    }
    for (const example of articleHost.querySelectorAll<HTMLElement>(
      "[data-example]",
    )) {
      if (catalog) {
        const dispose = catalog.mount(example, state.pageId);
        if (dispose) disposals.push(dispose);
        continue;
      }
      const asset =
        state.base + "assets/example-" + example.dataset.example + ".js";
      import(asset)
        .then(({ mount }) => {
          if (!example.isConnected) return;
          const dispose = mount(example);
          if (typeof dispose === "function") disposals.push(dispose);
        })
        .catch(() => {
          if (example.isConnected)
            example.textContent = "This example could not load.";
        });
    }
    for (const group of articleHost.querySelectorAll<HTMLElement>("[data-docs-code-group]")) {
      const fileGroups = [...group.querySelectorAll<HTMLElement>("[data-code-label]")].map((variant) => {
        const label = variant.dataset.codeLabel!;
        const snippet = readCode(variant.querySelector<HTMLElement>("pre code")!);
        return {
          value: frameworkKeys.find(key => frameworks[key] === label) ?? label,
          label,
          files: [{ name: snippetTitle(snippet.language), ...snippet }],
        };
      });
      lazyCodeBlock(group, create => {
        group.replaceChildren();
        return create(group, { fileGroups }).dispose;
      });
    }
    for (const pre of articleHost.querySelectorAll<HTMLPreElement>("article pre:not(.ui-code-block__viewport)")) {
      const code = pre.querySelector("code");
      if (pre.closest("[data-example], [data-docs-code-group]")) continue;
      const host = document.createElement("div");
      pre.after(host);
      if (!code) {
        host.className = "docs-pre-scroll";
        host.append(pre);
        disposals.push(attachScrollArea(host, pre, { axis: "x", observeContent: true }));
        continue;
      }
      const options = {
        title: pre.dataset.title,
        ...readCode(code),
      };
      lazyCodeBlock(pre, create => {
        const block = create(host, options);
        pre.remove();
        return block.dispose;
      });
    }
  }
  mountArticle();
  syncPage();
  window.addEventListener("pagehide", (e) => {
    if (!e.persisted) {
      unmountArticle();
      theme.dispose();
      menu.dispose();
      motion.dispose();
      sidebar.dispose();
      stopPageScroll();
    }
  });

  const stopSearch = mountDocsSearch(
    root,
    catalog?.search ?? createStaticSearchProvider(state.base + "assets/search.json"),
  );
  window.addEventListener("pagehide", event => { if (!event.persisted) stopSearch(); });

  function renderPage(doc: ParentNode, nextState: typeof state) {
    const nextArticle = doc.querySelector("main#article")!;
    const nextOutline = doc.querySelector("aside.outline")!;
    if (nextState.base !== state.base || !nextArticle || !nextOutline)
      throw Error("Unknown documentation page");
    unmountArticle();
    articleHost.replaceChildren(...nextArticle.childNodes);
    root.querySelector("aside.outline")!.replaceWith(nextOutline);
    Object.assign(state, nextState);
    sidebar.update({ ...navSettings, activeId: state.pageId });
    menu.closeMobile();
    apply();
    mountArticle();
    syncPage();
    articleHost.focus({ preventScroll: true });
    window.dispatchEvent(new Event("docs-page"));
  }

  if (!catalog) {
    routePages(sidebarItems.map((item) => item.href), (doc) => {
      const nextState = JSON.parse(doc.getElementById("docs-state")!.textContent!);
      const styleSelector = "link[data-example-style]";
      const styles = new Set(
        [...doc.querySelectorAll<HTMLLinkElement>(styleSelector)].map((link) =>
          link.getAttribute("href")!,
        ),
      );
      for (const link of document.querySelectorAll<HTMLLinkElement>(
        styleSelector,
      ))
        if (!styles.delete(link.getAttribute("href")!)) link.remove();
      for (const href of styles) {
        const sheet = document.createElement("link");
        sheet.rel = "stylesheet";
        sheet.href = href;
        sheet.dataset.exampleStyle = "";
        document.head.append(sheet);
      }
      document.title = doc.title;
      document
        .querySelector("meta[name=description]")!
        .setAttribute(
          "content",
          doc.querySelector("meta[name=description]")?.getAttribute("content") ??
            "",
        );
      renderPage(doc, nextState);
    });
  }
  return { state, root, prefs, savePrefs, setMode: theme.setMode, renderPage };
}
