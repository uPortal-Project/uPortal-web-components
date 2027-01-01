/**
 * Property declarations that read attributes as the Vue 2 components did: a boolean is false only
 * when it is absent or "false", a number that does not parse keeps the default, and removing an
 * attribute restores the default.
 */
import type { LitElement, PropertyDeclaration, PropertyDeclarations, PropertyValues } from 'lit';

export interface DefaultedProperty<T> extends PropertyDeclaration {
  readonly fallback: T;
}

function declare<T>(
  attribute: string,
  fallback: T,
  read: (value: string) => T,
): DefaultedProperty<T> {
  return {
    attribute,
    fallback,
    converter: { fromAttribute: (value) => (value === null ? fallback : read(value)) },
  };
}

export const text = (attribute: string, fallback = ''): DefaultedProperty<string> =>
  declare(attribute, fallback, (value) => value);

export const flag = (attribute: string, fallback = false): DefaultedProperty<boolean> =>
  declare(attribute, fallback, (value) => value !== 'false');

export const number = (attribute: string, fallback: number): DefaultedProperty<number> =>
  declare(attribute, fallback, (value) => {
    const parsed = Number.parseFloat(value);
    return Number.isNaN(parsed) ? fallback : parsed;
  });

/** One of the choices; another value keeps the default. */
export const choice = <T extends string>(
  attribute: string,
  choices: readonly T[],
  fallback: T,
): DefaultedProperty<T> =>
  declare(attribute, fallback, (value) => choices.find((known) => known === value) ?? fallback);

/** A property that pages and other components set from script; it has no attribute. */
export const data = <T>(fallback: T): DefaultedProperty<T> => ({ attribute: false, fallback });

/** Gives a property that a script set to undefined or null its default again; for `willUpdate`. */
export function restoreDefaults(element: LitElement, changed: PropertyValues): void {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the class of every Lit element
  const { elementProperties } = element.constructor as typeof LitElement;
  for (const name of changed.keys()) {
    const property = elementProperties.get(name);
    if (property && 'fallback' in property && Reflect.get(element, name) == null) {
      Reflect.set(element, name, property.fallback);
    }
  }
}

/** The default of each property, to assign in the constructor. */
export function defaults(properties: PropertyDeclarations): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(properties).flatMap(([name, property]) =>
      'fallback' in property ? [[name, property.fallback]] : [],
    ),
  );
}
