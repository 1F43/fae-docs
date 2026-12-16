/** Creates the interactive example workbench. */

import { createAccordion } from "@fae-suite/ui/accordion";
import { createActionButton } from "@fae-suite/ui/action-button";
import { createChoiceToggle } from "@fae-suite/ui/choice-toggle";
import { createColorPicker } from "@fae-suite/ui/color-picker";
import { createComboBox } from "@fae-suite/ui/combo-box";
import { createCopyableLabel } from "@fae-suite/ui/copyable-label";
import { createDialogHeader } from "@fae-suite/ui/dialog-header";
import { createIcon } from "@fae-suite/ui/icon";
import { createToggleSwitch } from "@fae-suite/ui/toggle-switch";
import type { ChoiceToggleSettings, ComboBoxOption, ComboBoxSettings } from "@fae-suite/ui";
import { containsOverlay } from "@fae-suite/core/overlay";
import { attachScrollArea } from "@fae-suite/core/scroll";
import { createDocsCodeBlock } from "./example";
import { prefs, savePrefs, state, root, setMode } from "./static";
import { resolveLayout, icons } from "./settings";

const panel = document.getElementById("workbench")!;
const trigger = document.getElementById("appearance-trigger")!;
panel.innerHTML = `<div class="wb-head"></div><div class="wb-scroll-frame"><div class="wb-scroll">
<div class="wb-row"><span>Layout</span><div class="layout-choice"></div></div>
<div class="wb-row"><span>Text size</span><div id="text-size"></div></div>
<div class="wb-row"><span>Accent color</span><div class="wb-accent"><div id="accent-preset"></div><div id="accent-picker"></div></div></div>
<div class="wb-row"><span>Color mode</span><div id="color-mode"></div></div>
<div class="wb-row"><span>Search</span><div id="search-place"></div></div>
<fieldset><legend>Visible elements</legend><div class="flags"></div></fieldset>
<div class="wb-icon"></div><div class="wb-config"></div></div></div>
<div class="wb-footer"><div id="reset-look"></div></div>`;

const find = (selector: string) => panel.querySelector<HTMLElement>(selector)!;
const stopScroll = attachScrollArea(find(".wb-scroll-frame"), find(".wb-scroll"), { axis: "y", observeContent: true });
window.addEventListener("pagehide", event => { if (!event.persisted) stopScroll(); });
function change(update: Record<string, unknown>) {
  savePrefs({ ...prefs(), ...update });
  sync();
}
function layoutChange(key: string, value: unknown) {
  change({ layout: { ...prefs().layout, [key]: value } });
}
function close(restoreFocus = true) {
  panel.hidden = true;
  trigger.setAttribute("aria-expanded", "false");
  if (restoreFocus) trigger.focus();
}
createDialogHeader(find(".wb-head"), {
  title: "Appearance",
  closeLabel: "Close appearance",
  onClose: () => close(),
});
const recipeOptions: ChoiceToggleSettings<"manual" | "compact"> = {
  value: state.recipe,
  ariaLabel: "Layout",
  options: [
    { value: "manual", label: "Manual" },
    { value: "compact", label: "Compact" },
  ],
  onChange: (recipe) => change({ recipe }),
};
const recipeControl = createChoiceToggle(find(".layout-choice"), recipeOptions);

function combo(
  host: HTMLElement,
  ariaLabel: string,
  options: ComboBoxOption[],
  onChange: (value: string) => void,
  extra: Partial<ComboBoxSettings> = {},
) {
  const settings = {
    ariaLabel,
    options,
    onChange,
    value: options[0].value,
    showSearch: false,
    showBackdrop: false,
    triggerWidth: "100%",
    ...extra,
  };
  const control = createComboBox(host, settings);
  return (value: string, choices = options) =>
    control.update({ ...settings, value, options: choices });
}
const sizes = [
  { value: "site", label: "Site default" },
  ...[11, 12, 13, 14, 15, 16, 18].map((n) => ({
    value: n + "px",
    label: n + " px",
  })),
];
const setSize = combo(find("#text-size"), "Text size", sizes, (value) =>
  change({ fontSize: value === "site" ? undefined : value }),
);
const theme = getComputedStyle(root);
const palette = [
  { value: "site", label: "Site default" },
  { value: theme.getPropertyValue("--docs-accent-forest").trim(), label: "Forest" },
  { value: theme.getPropertyValue("--docs-accent-indigo").trim(), label: "Indigo" },
  { value: theme.getPropertyValue("--docs-accent-clay").trim(), label: "Clay" },
  { value: theme.getPropertyValue("--docs-accent-blue").trim(), label: "Blue" },
  { value: theme.getPropertyValue("--docs-accent-berry").trim(), label: "Berry" },
];
const setPreset = combo(
  find("#accent-preset"),
  "Accent preset",
  palette,
  (value) => change({ accent: value === "site" ? undefined : value }),
);
const pickerHost = find("#accent-picker");
pickerHost.style.color = "var(--accent-color)";
const pickerSettings = {
  title: "Custom accent color",
  value: getComputedStyle(pickerHost).color,
  allowAlpha: false,
  onChange: (accent: string) => change({ accent }),
};
const picker = createColorPicker(pickerHost, pickerSettings);
const setColorMode = combo(
  find("#color-mode"),
  "Color mode",
  [
    { value: "system", label: "System" },
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
  ],
  (value) => {
    setMode(value);
    sync();
  },
);
const setSearch = combo(
  find("#search-place"),
  "Search placement",
  [
    { value: "header", label: "Header" },
    { value: "sidebar", label: "Sidebar" },
    { value: "off", label: "Off" },
  ],
  (value) => layoutChange("search", value === "off" ? false : value),
);

const flags = {
  header: "Header",
  sidebar: "Sidebar",
  outline: "On this page",
  breadcrumbs: "Breadcrumbs",
  pagination: "Previous / next",
  themeSwitch: "Color mode button",
} as const;
const toggles = Object.entries(flags).map(([key, label]) => {
  const row = document.createElement("label");
  const host = document.createElement("span");
  row.append(label, host);
  find(".flags").append(row);
  const options = {
    label,
    checked: false,
    onChange: (checked: boolean) => layoutChange(key, checked),
  };
  return {
    key: key as keyof typeof flags,
    options,
    toggle: createToggleSwitch(host, options),
  };
});

const iconBody = document.createElement("div");
iconBody.className = "wb-icon-content";
const iconSelect = document.createElement("div");
const copyHost = document.createElement("div");
iconBody.append(iconSelect, copyHost);
createAccordion(find(".wb-icon"), { summary: "Page icon", content: iconBody });
const iconChoices = icons.map((value) => ({
  value,
  label: value.replace(/Icon$/, "").replace(/([a-z])([A-Z])/g, "$1 $2"),
}));
function iconOption(option: ComboBoxOption) {
  const row = document.createElement("span");
  row.className = "wb-icon-option";
  const glyph = document.createElement("span");
  createIcon(glyph, { name: option.value as (typeof icons)[number] });
  row.append(glyph, option.label);
  return row;
}
const setIcon = combo(
  iconSelect,
  "Page icon",
  iconChoices,
  (value) => change({ icons: { ...prefs().icons, [state.pageId]: value } }),
  { showSearch: true, renderOption: iconOption, renderValue: iconOption },
);
const copyOptions = { content: "Copy icon name", ariaLabel: "Copy icon name" };
const copyIcon = createCopyableLabel(copyHost, copyOptions);

const codeHost = document.createElement("div");
createAccordion(find(".wb-config"), {
  summary: "Effective configuration",
  content: codeHost,
});
const codeSettings = { language: "json", copy: true, wrap: true };
const code = createDocsCodeBlock(codeHost, { ...codeSettings, code: "" });
createActionButton(find("#reset-look"), {
  kind: "standard",
  content: "Reset appearance",
  onClick() {
    savePrefs({});
    setMode("system");
    sync();
  },
});

function sync() {
  const p = prefs();
  const recipe = p.recipe ?? state.recipe;
  const layout = resolveLayout(
    state.site,
    state.pageLayout,
    p.layout ?? {},
  );
  recipeControl.update({ ...recipeOptions, value: recipe });
  for (const { key, toggle, options } of toggles)
    toggle.update({ ...options, checked: layout[key] });
  setSize(p.fontSize || "site");
  const accent = p.accent?.toLowerCase() || "site";
  setPreset(
    accent,
    palette.some((item) => item.value === accent)
      ? palette
      : [...palette, { value: accent, label: "Custom" }],
  );
  picker.update({
    ...pickerSettings,
    value: p.accent || getComputedStyle(pickerHost).color,
  });
  setColorMode(document.documentElement.dataset.mode!);
  setSearch(layout.search || "off");
  const icon =
    p.icons?.[state.pageId] ||
    root.querySelector<HTMLElement>(
      '.docs-sidebar [aria-current="page"] [data-icon]',
    )?.dataset.icon ||
    "DocumentIcon";
  setIcon(icon);
  copyIcon.update({ ...copyOptions, value: icon });
  code.update({
    ...codeSettings,
    code: JSON.stringify(
      {
        recipe,
        theme: {
          stylesheet: state.stylesheet,
          accent: p.accent || state.accent,
          fontSize: p.fontSize || state.fontSize,
        },
        layout,
      },
      null,
      2,
    ),
  });
}
trigger.onclick = () => {
  if (!panel.hidden) return close();
  panel.hidden = false;
  trigger.setAttribute("aria-expanded", "true");
  sync();
  find(".wb-head button").focus();
};
document.addEventListener("pointerdown", (e) => {
  if (
    !panel.hidden &&
    e.target instanceof Node &&
    e.target.isConnected &&
    !containsOverlay(panel, e.target) &&
    !trigger.contains(e.target)
  )
    close(false);
});
panel.onkeydown = (e) => {
  if (e.key === "Escape" && !e.defaultPrevented) close();
};
window.addEventListener("docs-mode", sync);
window.addEventListener("docs-page", () => {
  if (!panel.hidden) sync();
});
