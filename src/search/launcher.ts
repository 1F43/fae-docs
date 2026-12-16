import type { SearchProvider } from "./index";

export function mountDocsSearch(root: HTMLElement, search: SearchProvider) {
  const triggers = [...root.querySelectorAll<HTMLButtonElement>(".search-trigger")];
  const events = new AbortController();
  let show: ReturnType<typeof import("./panel").createSearchPanel> | undefined;
  let loading = false;
  async function open(trigger: HTMLButtonElement) {
    if (loading) return;
    if (show) return show(trigger);
    loading = true;
    const pending = new AbortController();
    let query = "";
    const cancel = () => pending.abort();
    document.addEventListener("pointerdown", cancel, { signal: pending.signal });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" || event.key === "Tab") return cancel();
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.key === "Backspace") query = query.slice(0, -1);
      else if (event.key.length === 1) query += event.key;
      else return;
      event.preventDefault();
      event.stopPropagation();
    }, { capture: true, signal: pending.signal });
    try {
      show = (await import("./panel")).createSearchPanel(root, search);
      if (!pending.signal.aborted && !events.signal.aborted && trigger.isConnected) show(trigger, query);
    } catch (error) {
      console.error(error);
    } finally {
      cancel();
      loading = false;
    }
  }
  for (const trigger of triggers) {
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.addEventListener("click", () => open(trigger), { signal: events.signal });
  }
  document.addEventListener("keydown", event => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
    const trigger = triggers.find(button => button.getClientRects().length);
    if (!trigger) return;
    event.preventDefault();
    open(trigger);
  }, { signal: events.signal });
  return () => events.abort();
}
