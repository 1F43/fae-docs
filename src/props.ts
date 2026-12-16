/** Defines and manages editable example properties. */

import { createActionButton } from '@fae-suite/ui/action-button';
import { createColorPicker } from '@fae-suite/ui/color-picker';
import { createComboBox } from '@fae-suite/ui/combo-box';
import { createNumberInput } from '@fae-suite/ui/number-input';
import { attachScrollArea } from '@fae-suite/ui/scroll-area';
import { createTextArea } from '@fae-suite/ui/text-area';
import { createTextField } from '@fae-suite/ui/text-field';
import { createToggleSwitch } from '@fae-suite/ui/toggle-switch';

export type OptionValue = string | boolean | number | null;
export type OptionValues = Record<string, OptionValue>;
type Field<K extends string, T extends OptionValue> = {
  key: string; label: string; kind: K; value: T;
  group?: string;
  visibleWhen?: { key: string; values: OptionValue[] }[];
};
export type OptionField =
  | Field<'toggle', boolean>
  | Field<'text', string>
  | Field<'color', string>
  | Field<'multiline', string>
  | (Field<'select', OptionValue> & { choices: OptionValue[]; choiceLabels?: Record<string, string>; searchable?: boolean })
  | (Field<'number', number> & { min: number; max: number; step?: number });
export interface PreviewOptions {
  read(): OptionValues;
  subscribe(change: () => void): () => void;
}

type PropControl<T> = { update(value: T): void; dispose(): void };

let nextFieldId = 0;

export function createPropsPanel(panel: HTMLElement, stage?: HTMLElement, { showReset = true } = {}) {
  let actions: HTMLElement | undefined;
  function toolbar() {
    if (!actions) {
      actions = panel.ownerDocument.createElement('div');
      actions.className = 'docs-preview-toolbar';
      if (stage) stage.append(actions);
      else panel.before(actions);
    }
    return actions;
  }
  panel.classList.add('docs-props');
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Props');
  const visibility: (() => void)[] = [];
  const groups = new Set<() => void>();
  const subscribers = new Set<() => void>();
  let resetting = false;
  function publish() {
    if (resetting) return;
    visibility.forEach(sync => sync());
    groups.forEach(notify => notify());
    subscribers.forEach(notify => notify());
  }
  const top = document.createElement('div');
  top.className = 'docs-props-heading';
  const label = document.createElement('strong');
  label.textContent = 'Props';
  top.append(label);
  const fields = document.createElement('div');
  fields.className = 'docs-prop-fields';
  const frame = document.createElement('div');
  frame.className = 'docs-props-scroll';
  fields.classList.add('docs-props-viewport');
  frame.append(fields);
  panel.append(top, frame);
  const stopScroll = attachScrollArea(frame, fields, { axis: 'y', observeContent: true });

  const entries: { isDefault(): boolean; reset(): void; dispose(): void }[] = [];
  const resetSettings = { kind: 'standard' as const, content: 'Reset', onClick() {
    resetting = true;
    try { entries.forEach(entry => entry.reset()); }
    finally { resetting = false; }
    refresh();
    publish();
  } };
  const resetButton = showReset ? createActionButton(top, { ...resetSettings, disabled: true }) : undefined;
  function refresh() {
    resetButton?.update({ ...resetSettings, disabled: entries.every((entry) => entry.isDefault()) });
  }

  function field<T>(title: string, initial: T, change: (value: T) => void, inline: boolean,
    mount: (slot: HTMLElement, change: (value: T) => void) => PropControl<T>) {
    panel.hidden = false;
    const row = document.createElement('div');
    row.className = inline ? 'docs-prop docs-prop-inline' : 'docs-prop';
    const caption = document.createElement('label');
    caption.textContent = title;
    const slot = document.createElement('div');
    row.append(caption, slot);
    fields.append(row);
    let value = initial;
    const control = mount(slot, set);
    const input = slot.querySelector<HTMLElement>('input, button, textarea');
    if (input) {
      if (!input.id) input.id = 'docs-prop-' + ++nextFieldId;
      caption.htmlFor = input.id;
    }
    if (slot.querySelector('label')) caption.remove();
    function set(next: T, notify = true) {
      if (Object.is(value, next)) return;
      value = next;
      control.update(value);
      if (notify) { change(value); publish(); }
      if (!resetting) refresh();
    }
    entries.push({ isDefault: () => Object.is(value, initial), reset: () => set(initial), dispose: control.dispose });
    return (next: T) => set(next, false);
  }

  return {
    subscribe(listener: () => void) {
      subscribers.add(listener);
      return () => { subscribers.delete(listener); };
    },
    fields(definitions: readonly OptionField[]): PreviewOptions {
      let values: OptionValues = {};
      let section: string | undefined;
      for (const item of definitions) {
        const { key, label, value, visibleWhen } = item;
        values[key] = value;
        if (item.group && item.group !== section) this.section(item.group);
        section = item.group;
        const change = (next: OptionValue) => {
          values = { ...values, [key]: next };
        };
        if (item.kind === 'toggle') this.toggle(label, item.value, change);
        else if (item.kind === 'color') this.color(label, item.value, change);
        else if (item.kind === 'number') this.number(label, item.value, { min: item.min, max: item.max, step: item.step }, change);
        else if (item.kind === 'select') {
          const options = item.choices.map((choice, i) => {
            const name = String(choice);
            const label = item.choiceLabels?.[name] ?? (choice == null || choice === '' ? 'As shown' :
              name.charAt(0).toUpperCase() + name.slice(1));
            return { value: String(i), label };
          });
          this.select(label, String(item.choices.indexOf(value)), options, index => change(item.choices[Number(index)]), item.searchable);
        } else {
          field(label, item.value, change, false, (slot, onChange) => {
            const settings = { label, value: item.value, onChange };
            const control = item.kind === 'multiline' ? createTextArea(slot, settings) : createTextField(slot, settings);
            return { update: value => control.update({ ...settings, value }), dispose: control.dispose };
          });
        }
        if (visibleWhen) {
          const row = fields.lastElementChild as HTMLElement;
          visibility.push(() => { row.hidden = !visibleWhen.every(rule => rule.values.includes(values[rule.key])); });
        }
      }
      visibility.forEach(sync => sync());
      return {
        read: () => values,
        subscribe(listener) {
          let previous = values;
          function update() {
            if (previous === values) return;
            previous = values;
            listener();
          }
          groups.add(update);
          return () => { groups.delete(update); };
        },
      };
    },
    color(title: string, value: string, change: (value: string) => void) {
      field(title, value, change, true, (slot, onChange) => {
        const auto = (doc: Document) => doc.createTextNode('Auto');
        const settings = (next: string) => ({
          title, value: next, onChange, allowAlpha: true,
          width: value ? undefined : 56,
          createTriggerContent: next ? undefined : auto,
        });
        const picker = createColorPicker(slot, settings(value));
        return { update: next => picker.update(settings(next)), dispose: picker.dispose };
      });
    },
    section(title: string) {
      const heading = document.createElement('strong');
      heading.className = 'docs-props-section';
      heading.textContent = title;
      fields.append(heading);
    },
    toolbar,
    action(title: string, onClick: () => void) {
      const button = createActionButton(toolbar(), { kind: 'standard', content: title, onClick });
      entries.push({ isDefault: () => true, reset() {}, dispose: button.dispose });
    },
    toggle(title: string, value: boolean, change: (value: boolean) => void) {
      field(title, value, change, true, (slot, onChange) => {
        const control = createToggleSwitch(slot, { label: title, checked: value, onChange });
        return { update: (checked) => control.update({ label: title, checked, onChange }), dispose: control.dispose };
      });
    },
    select<T extends string>(title: string, value: T, options: { label: string; value: T }[], change: (value: T) => void, searchable = false) {
      field(title, value, change, false, (slot, set) => {
        const settings = { ariaLabel: title, options, value, triggerWidth: '100%', triggerMinWidth: 0, showSearch: searchable,
          onChange: (next: string) => set(next as T) };
        const control = createComboBox(slot, settings);
        return { update: (next) => control.update({ ...settings, value: next }), dispose: control.dispose };
      });
    },
    number(title: string, value: number, bounds: { min: number; max: number; step?: number }, change: (value: number) => void) {
      return field(title, value, change, false, (slot, onChange) => {
        const settings = { ariaLabel: title, value, onChange, wheelStep: 'hover' as const, ...bounds };
        const control = createNumberInput(slot, settings);
        return { update: (next) => control.update({ ...settings, value: next }), dispose: control.dispose };
      });
    },
    dispose() {
      stopScroll();
      groups.clear();
      subscribers.clear();
      entries.forEach((entry) => entry.dispose());
      resetButton?.dispose();
      actions?.remove();
    },
  };
}

export type DocsProps = ReturnType<typeof createPropsPanel>;
