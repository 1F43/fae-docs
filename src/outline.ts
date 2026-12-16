/** Keeps the reader's section links in sync with the current heading. */

export function attachOutline(root: HTMLElement, catalog: boolean) {
  const links = [...root.querySelectorAll<HTMLAnchorElement>(".outline a")];
  if (!links.length) return () => {};
  const ids = links.map(link => decodeURIComponent(link.hash.slice(1)));
  const headings = root.querySelectorAll<HTMLElement>("main#article > article > :is(h2,h3)");
  const ordered = !catalog && headings.length === ids.length &&
    ids.every((id, index) => headings[index].id === id);
  const groups = new Map<string, HTMLAnchorElement[]>();
  for (const link of root.querySelectorAll<HTMLAnchorElement>(".outline a, .inline-outline a, .section-links a")) {
    const group = groups.get(link.hash);
    if (group) group.push(link);
    else groups.set(link.hash, [link]);
  }

  function currentSection() {
    const y = window.scrollY;
    if (y > 0 && window.innerHeight + y >= document.documentElement.scrollHeight - 2)
      return links.length - 1;
    if (ordered) {
      let low = 0, high = headings.length;
      while (low + 1 < high) {
        const mid = (low + high) >>> 1;
        const heading = headings[mid];
        const rect = heading.getBoundingClientRect();
        if (!rect.width && !rect.height) break;
        if (rect.top < 160) low = mid;
        else high = mid;
      }
      if (low + 1 === high) return low;
    }
    for (let i = ids.length - 1; i > 0; i--) {
      const heading = document.getElementById(ids[i]);
      if (heading && heading.getBoundingClientRect().top < 160) return i;
    }
    return 0;
  }

  let active = -1;
  function mark(index: number, current: boolean) {
    for (const link of groups.get(links[index].hash) ?? []) {
      link.classList.toggle("active", current);
      if (current) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }
  function update() {
    const next = currentSection();
    if (active === next) return;
    if (active !== -1) mark(active, false);
    active = next;
    mark(active, true);
  }
  update();
  window.addEventListener("scroll", update, { passive: true });
  return () => window.removeEventListener("scroll", update);
}
