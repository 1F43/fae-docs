/** Compiles documentation content into reader pages. */

import { readFile, readdir } from "node:fs/promises";
import { join, relative, posix } from "node:path";
import MarkdownIt from "markdown-it";
import { parse } from "yaml";
import { isTypeTable, tableFrame } from "./tables";
import { icons, validateLayout } from "./settings";
import type { DocsConfig, NavigationGroup } from "./config";
import type { SearchSection } from "./search/index";

interface PageToken {
  type: string;
  tag: string;
  attrs: [string, string][] | null;
  map: [number, number] | null;
  nesting: -1 | 0 | 1;
  level: number;
  children: PageToken[] | null;
  content: string;
  markup: string;
  info: string;
  meta: any;
  block: boolean;
  hidden: boolean;
  attrIndex(name: string): number;
  attrPush(pair: [string, string]): void;
  attrSet(name: string, value: string): void;
  attrGet(name: string): string | null;
  attrJoin(name: string, value: string): void;
}

const md = new MarkdownIt({ html: false });
const fence = md.renderer.rules.fence!;
const codeTab = (token: { type: string; info: string } | undefined) =>
  token?.type === "fence" ? /^\S+\s+tab="([^"]+)"\s*$/.exec(token.info)?.[1] : undefined;

md.renderer.rules.fence = (tokens, index, options, env, renderer) => {
  const html = fence(tokens, index, options, env, renderer);
  const label = codeTab(tokens[index]);
  if (!label) return html;
  const start = codeTab(tokens[index - 1]) ? "" : "<div data-docs-code-group>\n";
  const end = codeTab(tokens[index + 1]) ? "" : "</div>\n";
  return start + '<div data-code-label="' + md.utils.escapeHtml(label) + '"><p>' +
    md.utils.escapeHtml(label) + "</p>" + html + "</div>\n" + end;
};

const callouts = {
  NOTE: { tone: "info", title: "Note" },
  TIP: { tone: "success", title: "Tip" },
  IMPORTANT: { tone: "info", title: "Important" },
  WARNING: { tone: "warning", title: "Warning" },
  CAUTION: { tone: "error", title: "Caution" },
} as const;

md.core.ruler.before("inline", "docs_callouts", ({ tokens }) => {
  for (let i = 0; i < tokens.length; i++) {
    const opener = tokens[i];
    const inline = tokens[i + 2];
    if (opener.type !== "blockquote_open" || tokens[i + 1]?.type !== "paragraph_open" || inline?.type !== "inline")
      continue;
    const marker = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/.exec(inline.content);
    if (!marker) continue;
    const body = inline.content.slice(marker[0].length);
    if (!body && tokens[i + 4]?.type === "blockquote_close") continue;
    const { tone, title } = callouts[marker[1] as keyof typeof callouts];
    let end = i + 3;
    while (tokens[end].type !== "blockquote_close" || tokens[end].level !== opener.level) end++;

    opener.type = "docs_callout_open";
    opener.tag = "aside";
    opener.attrSet("class", "docs-callout");
    opener.attrSet("data-docs-callout", tone);
    opener.attrSet("aria-label", title);
    tokens[end].type = "docs_callout_close";
    tokens[end].tag = "aside";
    if (body) inline.content = body;
    else tokens.splice(i + 1, 3);
  }
});

md.renderer.rules.docs_callout_open = (tokens, index, options, _env, renderer) => {
  const title = tokens[index].attrGet("aria-label")!;
  const tone = tokens[index].attrGet("data-docs-callout")!;
  return renderer.renderToken(tokens, index, options) +
    '<div class="app-panel-hint"><div class="app-hint-message app-hint-message--' + tone +
    '"><div class="app-hint-message__content"><div class="docs-callout-content"><strong>' +
    md.utils.escapeHtml(title) + '</strong><div class="docs-callout-body">\n';
};
md.renderer.rules.docs_callout_close = () => "</div></div></div></div></div></aside>\n";
md.core.ruler.after("inline", "docs_type_tables", ({ tokens }) => {
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token.type !== "table_open") continue;
    const headers = [];
    for (let next = index + 1; next < tokens.length && tokens[next].type !== "thead_close"; next++) {
      if (tokens[next].type === "inline") headers.push(tokens[next]);
    }
    if (!isTypeTable(headers.map(header => header.content))) continue;
    token.attrSet("data-docs-type-table", "");
    token.attrJoin("class", "ui-type-table");
    const property = headers[0];
    property.content = "Property";
    const label = property.children?.[0];
    if (label?.type === "text") label.content = "Property";
  }
});
md.renderer.rules.table_open = (tokens, index, options, _env, renderer) =>
  tableFrame(tokens[index].attrGet("data-docs-type-table") !== null) +
  renderer.renderToken(tokens, index, options);
md.renderer.rules.table_close = () => "</table></div></div>\n";
export const escape = (value: unknown) => md.utils.escapeHtml(String(value));
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-") || "section";
async function sources(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const groups = await Promise.all(
    entries.map((e) =>
      e.isDirectory()
        ? sources(join(dir, e.name))
        : e.name.endsWith(".md")
          ? [join(dir, e.name)]
          : [],
    ),
  );
  return groups.flat().sort();
}
export async function compile(root: string, config: DocsConfig) {
  const docs = join(root, "docs"),
    files = await sources(docs);
  const pages = await Promise.all(
    files.map(async (file) => {
      const source = relative(docs, file).replaceAll("\\", "/");
      const raw = (await readFile(file, "utf8")).replace(/\r\n/g, "\n");
      const fm = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(raw);
      const meta = (fm ? parse(fm[1]) : undefined) ?? {};
      if (typeof meta !== "object" || Array.isArray(meta))
        throw Error(source + ": expected front matter object");
      for (const key of Object.keys(meta))
        if (!["id", "title", "description", "layout", "icon"].includes(key))
          throw Error(source + ": unknown field " + key);
      validateLayout(meta.layout, source);
      if (meta.icon && !icons.includes(meta.icon))
        throw Error(source + ": unknown icon " + meta.icon);
      const id = meta.id ?? source.slice(0, -3);
      if (!/^[\w-]+(?:\/[\w-]+)*$/.test(id))
        throw Error(source + ": invalid page ID " + id);
      const route = config.base + (id === "index" ? "" : id + "/");
      const tokens: PageToken[] = md.parse(raw.slice(fm?.[0].length || 0), {});
      let title = meta.title;
      if (tokens[0]?.tag === "h1") {
        title ??= tokens[1].content;
        tokens.splice(0, 3);
      }
      title ??= id;
      const headings: { id: string; title: string; level: number }[] = [];
      const used = new Set<string>(),
        examples = new Set<string>();
      const sections: SearchSection[] = [
        {
          page: title,
          title,
          url: route,
          path: [],
          text: meta.description ?? "",
          code: "",
        },
      ];
      const hierarchy: { level: number; title: string }[] = [];
      let section = sections[0];
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (token.type === "heading_open") {
          const name = tokens[i + 1].content;
          const level = Number(token.tag[1]);
          let anchor = slug(name),
            count = 1;
          while (used.has(anchor)) anchor = slug(name) + "-" + ++count;
          used.add(anchor);
          token.attrSet("id", anchor);
          if (["h2", "h3"].includes(token.tag))
            headings.push({
              id: anchor,
              title: name,
              level,
            });
          while (hierarchy.length && hierarchy.at(-1)!.level >= level)
            hierarchy.pop();
          section = {
            page: title,
            title: name,
            url: route + "#" + anchor,
            path: hierarchy.map((item) => item.title),
            text: "",
            code: "",
          };
          sections.push(section);
          hierarchy.push({ level, title: name });
        }
        if (token.type === "fence" || token.type === "code_block")
          section.code += " " + token.content;
        if (token.type === "inline") {
          const directive = /^::example\{#([\w-]+)\}$/.exec(token.content);
          if (directive) {
            const key = directive[1];
            if (!config.examples?.[key])
              throw Error(source + ": unknown example " + key);
            examples.add(key);
            token.type = "html_block";
            token.tag = "";
            token.children = null;
            token.content =
              '<div class="live-example" data-example="' +
              key +
              '"><noscript>Enable JavaScript to try this example.</noscript></div>';
            tokens.splice(i - 1, 3, token);
            i--;
            continue;
          }
          if (tokens[i - 1]?.type !== "heading_open") {
            section.text +=
              " " +
              (token.children || [])
                .map((t) => (t.type.endsWith("break") ? " " : t.content))
                .join("");
          }
          for (const child of token.children ?? [])
            if (child.type === "code_inline")
              section.code += " " + child.content;
        }
      }
      return {
        source,
        id,
        route,
        title,
        meta,
        headings,
        used,
        examples,
        sections,
        tokens,
        html: "",
      };
    }),
  );
  const ids = new Set(pages.map((p) => p.id));
  if (ids.size !== pages.length || !ids.has("index"))
    throw Error("docs: unique page IDs and an index page are required");
  const navigation = config.navigation ?? [
    "index",
    ...Array.from(ids).filter((id) => id !== "index"),
  ];
  if (!Array.isArray(navigation)) throw Error("navigation: expected an array");
  const flat = navigation.every((entry) => typeof entry === "string");
  const groups: NavigationGroup[] = flat
    ? [{ label: "Guide", pages: navigation as string[] }]
    : navigation.map((entry) => {
        if (
          !entry ||
          typeof entry !== "object" ||
          typeof entry.label !== "string" ||
          !entry.label.trim() ||
          !Array.isArray(entry.pages) ||
          !entry.pages.length ||
          !entry.pages.every((id: unknown) => typeof id === "string") ||
          (entry.collapsed !== undefined &&
            typeof entry.collapsed !== "boolean")
        )
          throw Error(
            "navigation: use page IDs or groups with a label and pages",
          );
        return entry;
      });
  const byPage = new Map(
    groups.flatMap((group, index) =>
      group.pages.map(
        (id) =>
          [
            id,
            {
              id: String(index),
              label: group.label,
              collapsed: group.collapsed ?? false,
            },
          ] as const,
      ),
    ),
  );
  const order = groups.flatMap((group) => group.pages);
  if (
    new Set(order).size !== pages.length ||
    order.length !== pages.length ||
    order.some((id) => !ids.has(id))
  )
    throw Error(
      "navigation: list each page ID exactly once: " +
        Array.from(ids).join(", "),
    );
  for (const p of pages) {
    for (const token of p.tokens)
      for (const child of token.children || []) {
        if (child.type !== "link_open") continue;
        const href = child.attrGet("href") || "";
        if (!href.startsWith("#") && !/^[^:?#]+\.md(?:#|$)/.test(href))
          continue;
        const [file, anchor] = href.split("#");
        const target = file
          ? pages.find(
              (q) =>
                q.source ===
                posix.normalize(posix.join(posix.dirname(p.source), file)),
            )
          : p;
        if (!target || (anchor && !target.used.has(decodeURIComponent(anchor))))
          throw Error(p.source + ": unresolved link " + href);
        child.attrSet("href", target.route + (anchor ? "#" + anchor : ""));
      }
    p.html = md.renderer.render(p.tokens, md.options, {});
  }
  return order.map((id) => ({
    ...pages.find((p) => p.id === id)!,
    group: byPage.get(id)!,
  }));
}
export type Page = Awaited<ReturnType<typeof compile>>[number];
