/** Resolves reader routes and navigation paths. */

import { LatestRequest } from "@fae-suite/core/state";
export function routePages(paths: string[], render: (doc: Document) => void) {
  const routes = new Set(paths);
  const pageKey = (url: URL) => url.pathname + url.search;
  let rendered = pageKey(new URL(location.href));
  const visits = new LatestRequest();
  let sequence = 0;
  const newEntry = () => Date.now().toString(36) + "-" + ++sequence;
  let entry = history.state?.docsEntry ?? newEntry();
  const offsets = new Map<string, number>();
  history.replaceState({ ...history.state, docsEntry: entry }, "");
  history.scrollRestoration = "manual";
  window.addEventListener("scroll", () => offsets.set(entry, scrollY), {
    passive: true,
  });

  function scrollToDestination(url: URL, restore: boolean) {
    if (restore && offsets.has(entry)) {
      window.scrollTo(0, offsets.get(entry)!);
      return;
    }
    let fragment = url.hash.slice(1);
    try {
      fragment = decodeURIComponent(fragment);
    } catch {
      /* Keep the literal fragment. */
    }
    const target = document.getElementById(fragment);
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }

  async function visit(url: URL, restore: boolean) {
    const signal = visits.begin();
    offsets.set(entry, scrollY);
    try {
      const key = pageKey(url);
      let doc: Document | undefined;
      if (key !== rendered) {
        const response = await fetch(key, { signal });
        if (!response.ok || new URL(response.url).origin !== location.origin)
          throw Error("Page unavailable");
        const html = await response.text();
        if (signal.aborted) return;
        doc = new DOMParser().parseFromString(html, "text/html");
      }
      if (restore) {
        entry = history.state?.docsEntry ?? newEntry();
        if (!history.state?.docsEntry)
          history.replaceState({ ...history.state, docsEntry: entry }, "");
      } else if (url.href !== location.href) {
        entry = newEntry();
        history.pushState({ docsEntry: entry }, "", url.href);
      }
      if (doc) {
        render(doc);
        rendered = key;
      }
      scrollToDestination(url, restore);
    } catch {
      if (signal.aborted) return;
      if (restore) location.reload();
      else location.assign(url.href);
    } finally {
      visits.finish(signal);
    }
  }

  document.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link =
      event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>("a[href]")
        : null;
    if (
      !link ||
      link.hasAttribute("download") ||
      (link.target && link.target !== "_self")
    )
      return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || !routes.has(url.pathname)) return;
    if (url.hash && pageKey(url) === rendered && !visits.pending) return;
    event.preventDefault();
    void visit(url, false);
  });
  window.addEventListener("popstate", () => {
    void visit(new URL(location.href), true);
  });
}
