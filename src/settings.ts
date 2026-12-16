/** Validates documentation layout settings. */

import type { Layout } from "./config";
export const defaults: Layout = {
  header: true,
  sidebar: true,
  outline: true,
  breadcrumbs: true,
  pagination: true,
  themeSwitch: true,
  search: "header",
};
export const icons = [
  "ClockIcon",
  "DocumentIcon",
  "TableViewIcon",
  "InfoIcon",
  "FolderIcon",
  "ChartIcon",
  "DockIcon",
] as const;
export function resolveLayout(
  ...layers: Partial<Layout>[]
): Layout {
  return Object.assign({}, defaults, ...layers);
}
export function validateLayout(input: unknown, source: string) {
  if (input === undefined) return;
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error(source + ": expected layout object");
  for (const [key, value] of Object.entries(input)) {
    if (
      !Object.hasOwn(defaults, key) ||
      (key === "search"
        ? ![false, "header", "sidebar"].includes(value)
        : typeof value !== "boolean")
    )
      throw Error(source + ": invalid layout." + key);
  }
}
