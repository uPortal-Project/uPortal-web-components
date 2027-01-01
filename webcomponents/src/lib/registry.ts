/** The portal's portlet registry: a tree of categories, read into one list of portlets. */
import { isObject, listIn, textIn, type JsonObject } from './guards';
import { safeUrl } from './safe-url';

export interface Parameter {
  readonly value?: string | undefined;
  readonly description?: string | undefined;
}

/** A portlet as components show it, and as a page can give it to an element. */
export interface Portlet {
  readonly id?: number | string | undefined;
  readonly fname: string;
  readonly title: string;
  readonly name?: string | undefined;
  readonly description?: string | undefined;
  readonly parameters?: Readonly<Record<string, Parameter>> | undefined;
  /** The names of the categories that list the portlet. */
  readonly categories?: readonly string[] | undefined;
}

function readParameters(value: unknown): Record<string, Parameter> {
  return Object.fromEntries(
    Object.entries(isObject(value) ? value : {}).map(([name, entry]) => {
      const known = isObject(entry) ? entry : {};
      return [name, { value: textIn(known['value']), description: textIn(known['description']) }];
    }),
  );
}

function* walk(category: JsonObject): Generator<Portlet> {
  const name = textIn(category['name']);
  for (const portlet of listIn(category['portlets']).filter(isObject)) {
    const fname = textIn(portlet['fname']);
    if (fname !== undefined) {
      const { id } = portlet;
      yield {
        id: typeof id === 'number' || typeof id === 'string' ? id : undefined,
        fname,
        title: textIn(portlet['title']) ?? fname,
        name: textIn(portlet['name']),
        description: textIn(portlet['description']),
        parameters: readParameters(portlet['parameters']),
        categories: name === undefined ? [] : [name],
      };
    }
  }
  const children = [...listIn(category['categories']), ...listIn(category['subcategories'])];
  for (const child of children.filter(isObject)) {
    yield* walk(child);
  }
}

/** Every portlet of a registry answer once, by fname, with all the categories that list it. */
export function readRegistry(body: unknown): Portlet[] {
  if (!isObject(body)) {
    throw new TypeError('the registry is not an object');
  }
  const { registry } = body;
  const portlets = new Map<string, Portlet>();
  for (const portlet of walk(isObject(registry) ? registry : body)) {
    const known = portlets.get(portlet.fname);
    const categories = [...(known?.categories ?? []), ...(portlet.categories ?? [])];
    portlets.set(portlet.fname, {
      ...(known ?? portlet),
      categories: [...new Set(categories)],
    });
  }
  return [...portlets.values()];
}

/** The value of a publishing parameter, if it has one. */
export function parameter(portlet: Portlet, name: string): string | undefined {
  return portlet.parameters?.[name]?.value || undefined;
}

export interface PortletLink {
  /** Undefined when the address is not one that a link may have. */
  readonly href: string | undefined;
  /** An address outside the portal opens in a new tab. */
  readonly target: '_self' | '_blank';
  readonly rel: string | undefined;
}

/**
 * Where a portlet opens: its `alternativeMaximizedLink` in a new tab, else its own page, which is
 * `prefix` and its fname.
 */
export function portletLink(portlet: Portlet, prefix: string): PortletLink {
  const alternative = safeUrl(parameter(portlet, 'alternativeMaximizedLink'));
  return alternative === undefined
    ? { href: safeUrl(prefix + encodeURIComponent(portlet.fname)), target: '_self', rel: undefined }
    : { href: alternative, target: '_blank', rel: 'noopener noreferrer' };
}
