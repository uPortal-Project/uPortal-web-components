/**
 * Texts in the page's language. A catalog has flat keys by language; a page can replace texts
 * (esco's `messages` attribute), and every element that uses the catalog then renders again.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';

export type Texts = Readonly<Record<string, string>>;

/** Nested texts, as in `{ message: { favorites: { add: 'Star it' } } }`. */
export interface NestedTexts {
  readonly [key: string]: string | NestedTexts;
}

export interface Override {
  readonly locales: readonly string[];
  readonly messages: NestedTexts;
}

function flatten(texts: NestedTexts, prefix = ''): [string, string][] {
  return Object.entries(texts).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [[prefix + key, value] as [string, string]]
      : flatten(value, `${prefix}${key}.`),
  );
}

/** A language tag in lower case, and its language alone: `fr-CA` gives `fr-ca` and `fr`. */
function tags(tag: string): [exact: string, language: string] {
  const exact = tag.toLowerCase().replaceAll('_', '-');
  return [exact, exact.replace(/-.*/, '')];
}

/** The page's language, else the languages the browser asks for; the most specific tag first. */
export function pageLanguages(): string[] {
  const languages = document.documentElement.lang
    ? [document.documentElement.lang]
    : navigator.languages;
  return languages.flatMap(tags);
}

export class Catalog {
  readonly #texts = new Map<string, Map<string, string>>();
  readonly #hosts = new Set<ReactiveControllerHost>();

  constructor(texts: Readonly<Record<string, Texts>>) {
    for (const [language, entries] of Object.entries(texts)) {
      this.#texts.set(language, new Map(Object.entries(entries)));
    }
  }

  /** The text in the page's language, else in English, else the key. */
  text(key: string): string {
    const languages = pageLanguages();
    // One language per page: the first that the catalog has, not a mix of the browser's
    const first = languages.find((language) => this.#texts.has(language)) ?? 'en';
    for (const language of [...tags(first), 'en']) {
      const found = this.#texts.get(language)?.get(key);
      if (found !== undefined) {
        return found;
      }
    }
    return key;
  }

  /** Replaces texts for some locales, for every element of the page. */
  override(overrides: readonly Override[]): void {
    for (const { locales, messages } of overrides) {
      for (const locale of locales.map((tag) => tags(tag)[0])) {
        const texts = this.#texts.get(locale) ?? new Map<string, string>();
        for (const [key, value] of flatten(messages)) {
          texts.set(key, value);
        }
        this.#texts.set(locale, texts);
      }
    }
    for (const host of this.#hosts) {
      host.requestUpdate();
    }
  }

  /** Renders the host again when texts change, while it is connected. */
  observe(host: ReactiveControllerHost): void {
    const controller: ReactiveController = {
      hostConnected: () => this.#hosts.add(host),
      hostDisconnected: () => this.#hosts.delete(host),
    };
    host.addController(controller);
  }
}
