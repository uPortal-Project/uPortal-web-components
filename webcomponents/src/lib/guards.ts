/** Checks of values the types do not know: API answers, attributes and events. */

export type JsonObject = Readonly<Record<string, unknown>>;

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A string with more than space in it, else undefined. */
export function textIn(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

export function listIn(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

/** The detail of a custom event, which any script of the page can dispatch. */
export function detailOf(event: Event): unknown {
  return event instanceof CustomEvent ? event.detail : undefined;
}

/** The value of the field that an event's listener is on. */
export function fieldValue({ currentTarget }: Event): string {
  return currentTarget instanceof HTMLInputElement || currentTarget instanceof HTMLSelectElement
    ? currentTarget.value
    : '';
}
