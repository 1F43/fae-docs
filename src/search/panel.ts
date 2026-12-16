/** Creates the reader search panel and its interactions. */

import { LatestRequest } from "@fae-suite/core/state";
import { verticalIndex } from "@fae-suite/core/navigation";
import { createActionButton } from "@fae-suite/ui/action-button";
import { createHintMessage } from "@fae-suite/ui/hint-message";
import { createIcon } from "@fae-suite/ui/icon";
import { createLink } from "@fae-suite/ui/link";
import { createSearchInput } from "@fae-suite/ui/search-input";
import { createSlimLoader } from "@fae-suite/ui/slim-loader";
import { showDialog } from "@fae-suite/ui/dialog";
import { attachScrollArea } from "@fae-suite/core/scroll";
import type { SearchHit, SearchProvider, SearchResponse } from "./index";

function highlight(
  element: HTMLElement,
  text: string,
  matched: ReadonlySet<string>,
) {
  let offset = 0;
  for (const word of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    if (!matched.has(word[0].normalize("NFC").toLowerCase())) continue;
    element.append(text.slice(offset, word.index));
    const emphasis = document.createElement("mark");
    emphasis.textContent = word[0];
    element.append(emphasis);
    offset = word.index + word[0].length;
  }
  element.append(text.slice(offset));
}

function resultLabel(hit: SearchHit) {
  const label = document.createElement("span");
  label.className = "docs-search-result-label";
  const glyph = document.createElement("span");
  glyph.className = "docs-search-result-icon";
  createIcon(glyph, {
    name: (hit.url.startsWith("#") ? hit.url.includes("/") : hit.url.includes("#")) ? "TableViewIcon" : "DocumentIcon",
  });
  const body = document.createElement("span");
  body.className = "docs-search-result-body";
  const title = document.createElement("strong");
  const matched = new Set(hit.matched);
  highlight(title, hit.title, matched);
  body.append(title);
  if (hit.path.length || hit.excerpt) {
    const detail = document.createElement("span");
    detail.className = "docs-search-excerpt";
    const prefix = hit.path.join(" › ");
    if (prefix) detail.append(prefix + (hit.excerpt ? " · " : ""));
    highlight(detail, hit.excerpt, matched);
    body.append(detail);
  }
  label.append(glyph, body);
  return label;
}

export function createSearchPanel(root: HTMLElement, search: SearchProvider) {
  let open = false;
  return function show(opener: HTMLButtonElement, initialQuery = "") {
    if (open) return;
    open = true;
    let navigated = false;
    const queries = new LatestRequest();
    let input: HTMLInputElement;
    const panel = showDialog(root, {
      title: "Search documentation",
      variant: "default",
      className: "docs-search",
      initialFocus: () => input,
      restoreFocus: () => (navigated ? false : opener),
      onClose() {
        queries.cancel();
      },
      mountContent(host) {
        host.innerHTML = `
          <div class="docs-search-field"></div>
          <div class="docs-search-scroll-frame"><div class="docs-search-scroll">
            <p class="docs-search-caption"></p>
            <div class="docs-search-message"></div>
            <div class="docs-search-results ui-command-list" id="docs-search-results" role="listbox" aria-label="Search results"></div>
          </div></div>
          <footer class="docs-search-footer">
            <span class="docs-search-count" role="status"></span>
            <span class="docs-search-keys"><span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span><span><kbd>↵</kbd> Open</span><span><kbd>Esc</kbd> Close</span></span>
          </footer>`;
        const list = host.querySelector<HTMLElement>(".docs-search-results")!;
        const message = host.querySelector<HTMLElement>(
          ".docs-search-message",
        )!;
        const caption = host.querySelector<HTMLElement>(
          ".docs-search-caption",
        )!;
        const count = host.querySelector<HTMLElement>(".docs-search-count")!;
        const scroller = host.querySelector<HTMLElement>(
          ".docs-search-scroll",
        )!;
        const stopScroll = attachScrollArea(scroller.parentElement!, scroller, { axis: "y", observeContent: true });
        let links: HTMLAnchorElement[] = [];
        let active = -1;
        const disposals: (() => void)[] = [];
        const field = createSearchInput(
          host.querySelector(".docs-search-field")!,
          {
            placeholder: "Search pages and sections…",
            defaultValue: initialQuery,
            ariaLabel: "Search pages and sections",
            clearable: true,
            onChange: update,
          },
        );
        input = host.querySelector("input")!;
        input.inputMode = "search";
        input.setAttribute("role", "combobox");
        input.setAttribute("aria-controls", list.id);
        input.setAttribute("aria-autocomplete", "list");
        input.autocomplete = "off";
        input.spellcheck = false;

        function select(index: number, scroll = false) {
          links[active]?.setAttribute("aria-selected", "false");
          active = index;
          const link = links[active];
          if (!link) {
            input.removeAttribute("aria-activedescendant");
            return;
          }
          link.setAttribute("aria-selected", "true");
          input.setAttribute("aria-activedescendant", link.id);
          if (scroll) link.scrollIntoView({ block: "nearest" });
        }

        function clear() {
          select(-1);
          for (const dispose of disposals.splice(0)) dispose();
          list.replaceChildren();
          message.replaceChildren();
          links = [];
          list.hidden = true;
          input.setAttribute("aria-expanded", "false");
          caption.textContent = "";
          count.textContent = "";
        }

        function display({ hits, related }: SearchResponse, query: string) {
          clear();
          scroller.scrollTop = 0;
          if (!hits.length) {
            const hint = createHintMessage(message, {
              content: query
                ? "No results. Try a shorter phrase or a page title."
                : "No pages to search.",
            });
            disposals.push(hint.dispose);
            return;
          }
          caption.textContent = query
            ? related
              ? "Related matches"
              : ""
            : "Browse pages";
          const groups = new Map<string, HTMLElement>();
          for (const hit of hits) {
            const pageUrl = hit.url.split(hit.url.startsWith("#") ? "/" : "#")[0];
            let group = groups.get(pageUrl);
            if (!group) {
              group = document.createElement("div");
              group.className = "docs-search-group";
              group.setAttribute("role", "group");
              group.setAttribute("aria-label", hit.page);
              if (query) {
                const heading = document.createElement("div");
                heading.className =
                  "docs-search-group-title app-combobox-group-label";
                heading.textContent = hit.page;
                heading.setAttribute("aria-hidden", "true");
                group.append(heading);
              }
              groups.set(pageUrl, group);
              list.append(group);
            }
            const link = createLink(group, {
              href: hit.url,
              label: resultLabel(hit),
              className: "docs-search-result",
              variant: "quiet",
              underline: "none",
              onPress(event) {
                if (
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                navigated = true;
                queueMicrotask(panel.close);
              },
            });
            disposals.push(link.dispose);
            const anchor = group.lastElementChild as HTMLAnchorElement;
            anchor.setAttribute("role", "option");
            anchor.setAttribute("aria-selected", "false");
            anchor.tabIndex = -1;
          }
          links = [...list.querySelectorAll<HTMLAnchorElement>("a")];
          links.forEach((anchor, row) => {
            anchor.id = "docs-search-result-" + row;
            anchor.onpointermove = () => {
              if (active !== row) select(row);
            };
          });
          list.hidden = false;
          input.setAttribute("aria-expanded", "true");
          count.textContent =
            hits.length + (hits.length === 1 ? " result" : " results");
          select(0);
        }

        async function update(value: string) {
          const signal = queries.begin();
          const query = value.trim();
          list.inert = true;
          input.removeAttribute("aria-activedescendant");
          message.setAttribute("aria-busy", "true");
          try {
            const response = await search(query, signal);
            if (!signal.aborted) display(response, query);
          } catch {
            if (signal.aborted) return;
            clear();
            const hint = createHintMessage(message, {
              tone: "error",
              content: "Search could not load.",
            });
            const retry = createActionButton(message, {
              kind: "toolbar",
              content: "Retry",
              onClick: () => void update(input.value),
            });
            disposals.push(hint.dispose, retry.dispose);
          } finally {
            if (queries.finish(signal)) {
              message.removeAttribute("aria-busy");
              list.inert = false;
            }
          }
        }

        input.onkeydown = (event) => {
          if (event.isComposing || event.defaultPrevented || queries.pending || !links.length) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            select(verticalIndex(event.key, active, links.length)!, true);
          } else if (event.key === "Enter") {
            event.preventDefault();
            links[active]?.click();
          }
        };
        clear();
        const loader = createSlimLoader(message, {
          label: "Loading search index",
        });
        disposals.push(loader.dispose);
        void update(initialQuery);
        return () => {
          queries.cancel();
          stopScroll();
          clear();
          field.dispose();
          open = false;
        };
      },
    });
  };
}
