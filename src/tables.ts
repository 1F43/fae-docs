/** Provides table helpers for documentation pages. */

export function isTypeTable(headers: string[]) {
  const names = headers.map(header => header.trim().toLowerCase());
  return (names[0] === "prop" || names[0] === "property") &&
    names[1] === "type" && names.includes("description");
}

export function tableFrame(types: boolean) {
  return '<div class="table-scroll">' + (types
    ? '<div class="ui-type-table-frame">'
    : '<div class="table-viewport ui-scroll-viewport" tabindex="0">');
}
