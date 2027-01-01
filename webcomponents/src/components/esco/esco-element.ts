import { LitElement, type PropertyValues } from 'lit';
import { isObject } from '../../lib/guards';
import type { NestedTexts, Override } from '../../lib/messages';
import { focusStyles, noticeStyles } from '../../lib/notice';
import { restoreDefaults } from '../../lib/properties';
import { catalog } from './texts';

/** What the esco elements share: their texts and the `messages` attribute that replaces them. */
export abstract class EscoElement extends LitElement {
  static override properties = { messages: {} };

  static override styles = [noticeStyles, focusStyles];

  /** Texts for some locales, as an array or its JSON: see docs/esco-content-menu.md. */
  declare messages: string | readonly Override[] | undefined;

  constructor() {
    super();
    catalog.observe(this);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    restoreDefaults(this, changed);
    if (changed.has('messages') && this.messages) {
      catalog.override(readOverrides(this.messages));
    }
  }

  protected msg(key: string): string {
    return catalog.text(`message.${key}`);
  }
}

function isTexts(value: unknown): value is NestedTexts {
  return (
    isObject(value) &&
    Object.values(value).every((text) => typeof text === 'string' || isTexts(text))
  );
}

function isOverride(value: unknown): value is Override {
  return isObject(value) && Array.isArray(value['locales']) && isTexts(value['messages']);
}

function readOverrides(messages: string | readonly Override[]): readonly Override[] {
  let overrides: unknown = messages;
  if (typeof messages === 'string') {
    try {
      overrides = JSON.parse(messages);
    } catch {
      overrides = undefined;
    }
  }
  if (Array.isArray(overrides) && overrides.every(isOverride)) {
    return overrides;
  }
  console.error('esco: messages is not a list of { locales, messages }');
  return [];
}
