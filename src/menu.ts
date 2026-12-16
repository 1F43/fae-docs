/** Builds reader navigation menus. */

import { createHamburgerButton } from "@fae-suite/ui/hamburger-button";

export interface DocsMenuOptions {
  navigation: HTMLElement;
  logo?: Node;
  label?: string;
  onChange?(open: boolean, mobile: boolean): void;
}

export function createDocsMenu(host: HTMLElement, options: DocsMenuOptions) {
  const { navigation, logo } = options;
  const doc = host.ownerDocument;
  const mobile = doc.defaultView!.matchMedia("(max-width: 760px)");
  let desktopOpen = true;
  let mobileOpen = false;
  const control = createHamburgerButton(host, {
    label: options.label ?? "Documentation menu",
    customIcon: !!logo,
    content: logo,
    className: "docs-menu-button",
    onClick() {
      if (mobile.matches) mobileOpen = !mobileOpen;
      else desktopOpen = !desktopOpen;
      sync();
      if (mobileOpen)
        navigation.querySelector<HTMLElement>(".app-accordion__summary")?.focus();
    },
  });
  const button = host.lastElementChild as HTMLButtonElement;
  if (navigation.id) button.setAttribute("aria-controls", navigation.id);

  function sync() {
    const open = !button.hidden && (mobile.matches ? mobileOpen : desktopOpen);
    if (!open && navigation.contains(doc.activeElement)) button.focus({ preventScroll: true });
    navigation.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    button.title = open ? "Hide documentation navigation" : "Show documentation navigation";
    options.onChange?.(open, mobile.matches);
  }
  function closeMobile() {
    mobileOpen = false;
    sync();
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape" || event.defaultPrevented || !mobileOpen) return;
    event.preventDefault();
    closeMobile();
    button.focus({ preventScroll: true });
  }
  function onLink(event: MouseEvent) {
    if (!mobileOpen || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
    if (link?.href === doc.location.href) closeMobile();
  }
  mobile.addEventListener("change", closeMobile);
  doc.addEventListener("keydown", onKeyDown);
  navigation.addEventListener("click", onLink);
  sync();
  return {
    button,
    sync,
    closeMobile,
    get mobile() { return mobile.matches; },
    dispose() {
      mobile.removeEventListener("change", closeMobile);
      doc.removeEventListener("keydown", onKeyDown);
      navigation.removeEventListener("click", onLink);
      control.dispose();
      button.remove();
    },
  };
}
