/** Builds and queries the documentation search index. */

import MiniSearch, { type SearchResult } from "minisearch";

export interface SearchSection {
  page: string;
  title: string;
  url: string;
  path: string[];
  text: string;
  code: string;
}

const tokenize = (text: string) =>
  text
    .replace(/([\p{Ll}\d])([\p{Lu}])/gu, "$1 $2")
    .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const normalize = (term: string) => term.normalize("NFC").toLowerCase();
const words = (text: string) => tokenize(text).map(normalize);
const queryFillers = new Set(
  "a an are can could do does how i in is it me of on please the to what where which you".split(
    " ",
  ),
);
const options = {
  idField: "url",
  fields: ["title", "hierarchy", "text", "code"],
  storeFields: ["page", "title", "url", "path", "text", "code"],
  tokenize,
  processTerm: normalize,
};

export function buildSearchIndex(sections: SearchSection[]) {
  const index = new MiniSearch(options);
  index.addAll(
    sections.map((section) => ({
      ...section,
      hierarchy: [section.page, ...section.path].join(" "),
    })),
  );
  return JSON.stringify({
    index,
    pages: sections.filter((section) => section.url.startsWith("#") ? !section.url.includes("/") : !section.url.includes("#")),
  });
}

export interface SearchHit {
  page: string;
  title: string;
  url: string;
  path: string[];
  excerpt: string;
  matched: readonly string[];
}
export interface SearchResponse {
  hits: SearchHit[];
  related: boolean;
}
export type SearchProvider = (
  query: string,
  signal: AbortSignal,
) => Promise<SearchResponse>;

function excerpt(text: string, matched: Set<string>) {
  const plain = text.trim().replace(/\s+/gu, " ");
  if (!plain) return "";
  const sentences = plain.split(/(?<=[.!?])\s+/u);
  let best = plain;
  let bestCoverage = 0;
  for (const sentence of sentences) {
    const coverage = new Set(
      words(sentence).filter((word) => matched.has(word)),
    ).size;
    if (coverage > bestCoverage) {
      best = sentence.trim();
      bestCoverage = coverage;
    }
  }
  if (best.length <= 160) return best;
  const firstMatch = [...best.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].find((match) =>
    matched.has(normalize(match[0])),
  );
  const startAt = Math.max(0, (firstMatch?.index ?? 0) - 48);
  const start = startAt ? best.indexOf(" ", startAt) + 1 : 0;
  const end =
    start + 155 < best.length
      ? best.lastIndexOf(" ", start + 155)
      : best.length;
  const cut = end > start ? end : start + 155;
  return (
    (start ? "…" : "") + best.slice(start, cut) + (cut < best.length ? "…" : "")
  );
}

function toHit(
  section: SearchSection,
  match?: SearchResult["match"],
): SearchHit {
  const matched = new Set(Object.keys(match ?? {}));
  const bodyMatched =
    match && Object.values(match).some((fields) => fields.includes("text"));
  const codeMatched =
    match && Object.values(match).some((fields) => fields.includes("code"));
  return {
    page: section.page,
    title: section.title,
    url: section.url,
    path: section.path,
    excerpt: excerpt(
      codeMatched && !bodyMatched ? section.code : section.text,
      matched,
    ),
    matched: [...matched],
  };
}

export async function readSearchIndex(data: {
  index: ReturnType<MiniSearch["toJSON"]>;
  pages: SearchSection[];
}) {
  const index = await MiniSearch.loadJSAsync(data.index, options);
  return (query: string): SearchResponse => {
    const tokens = words(query);
    if (!query.trim())
      return {
        hits: data.pages.slice(0, 8).map((page) => toHit(page)),
        related: false,
      };
    if (!tokens.length) return { hits: [], related: false };
    const meaningful = tokens.filter((word) => !queryFillers.has(word));
    const terms = [...new Set(meaningful.length ? meaningful : tokens)];
    const boost = {
      title: 5,
      hierarchy: 1.35,
      text: 1,
      code: 1.5,
    };
    const phrase = normalize(query.trim().replace(/\s+/gu, " "));
    const meaningfulPhrase = terms.join(" ");
    const boosts = new Map<string, number>();
    const searchOptions = {
      combineWith: "AND" as const,
      boost,
      prefix: (term: string, i: number) =>
        i === terms.length - 1 && term.length >= 2,
      boostDocument: (
        _id: unknown,
        _term: string,
        stored?: Record<string, unknown>,
      ) => {
        const section = stored as unknown as SearchSection;
        const cached = boosts.get(section.url);
        if (cached !== undefined) return cached;
        let weight = 1;
        if (normalize(section.title) === phrase) weight = 5;
        else if (terms.length > 1) {
          const title = words(section.title)
            .filter((term) => !queryFillers.has(term))
            .join(" ");
          if (title.includes(meaningfulPhrase)) weight = 1.8;
          else if (words(section.text).join(" ").includes(meaningfulPhrase))
            weight = 1.25;
        }
        boosts.set(section.url, weight);
        return weight;
      },
    };
    const input = meaningfulPhrase;
    let results = index.search(input, searchOptions);
    if (!results.length)
      results = index.search(input, {
        ...searchOptions,
        fuzzy: (term) => (term.length >= 4 && !/[\d]/u.test(term) ? 1 : false),
      });
    const related = !results.length && terms.length > 1;
    if (related)
      results = index.search(input, { ...searchOptions, combineWith: "OR" });
    return {
      related,
      hits: results
        .slice(0, 16)
        .map((result) =>
          toHit(result as unknown as SearchSection, result.match),
        ),
    };
  };
}
