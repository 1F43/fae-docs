/** Creates section markup for documentation pages. */

import { isTypeTable, tableFrame } from "./tables";
import { escapeHtml as e } from "./template";

export interface CatalogSection {
  title: string;
  text: string;
  code?: string;
  codeLanguage?: string;
  codeLabel?: string;
  table?: { headings: string[]; rows: string[][] };
  checklist?: string[];
  links?: [label: string, href: string][];
  example?: string;
}

export function sectionMarkup(section: CatalogSection, id: string) {
  const { table, code, checklist, links } = section;
  const content = [`<h2 tabindex="-1" id="${e(id)}">${e(section.title)}</h2><p>${e(section.text)}</p>`];
  if (code) {
    const language = section.codeLanguage ?? (/^\s*</.test(code) ? "html" : /^\s*[.@:#]/.test(code) ? "css" : "typescript");
    content.push(`<pre data-title="${e(section.codeLabel ?? section.title)}"><code class="language-${e(language)}">${e(code)}</code></pre>`);
  }
  if (section.example) content.push(`<div class="live-example" data-example="${e(section.example)}"></div>`);
  if (table) {
    const types = isTypeTable(table.headings);
    const labels = table.headings.map((label, i) =>
      `<th scope="col">${types && i === 0 ? "Property" : e(label)}</th>`).join("");
    const rows = table.rows.map(row => "<tr>" + row.map(value => `<td>${e(value)}</td>`).join("") + "</tr>").join("");
    content.push(`${tableFrame(types)}<table${types ? ' data-docs-type-table class="ui-type-table"' : ""}><thead><tr>${labels}</tr></thead><tbody>${rows}</tbody></table></div></div>`);
  }
  if (checklist) content.push("<ol>" + checklist.map(step => `<li>${e(step)}</li>`).join("") + "</ol>");
  if (links) content.push("<ul>" + links.map(([label, href]) =>
    `<li><a href="${e(href)}">${e(label)}</a></li>`).join("") + "</ul>");
  return content.join("");
}
