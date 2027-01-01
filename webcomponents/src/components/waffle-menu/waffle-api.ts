import { fetchJson } from '../../lib/portal-api';
import { parameter, portletLink, readRegistry, type PortletLink } from '../../lib/registry';

export interface WaffleRequest {
  readonly url: string;
  readonly userInfoUrl: string | undefined;
  readonly tokenOrigins?: string;
}

export interface WaffleEntry {
  readonly label: string;
  readonly icon: string | undefined;
  readonly link: (prefix: string) => PortletLink;
}

/** The registry's portlets as menu entries: the waffle's own label and icon win. */
export async function loadEntries(
  request: WaffleRequest,
  signal: AbortSignal,
): Promise<WaffleEntry[]> {
  const registry = readRegistry(await fetchJson({ ...request, signal }));
  return registry.map((portlet) => ({
    label: parameter(portlet, 'waffleLabel') ?? portlet.title,
    icon: parameter(portlet, 'waffleIconUrl') ?? parameter(portlet, 'iconUrl'),
    link: (prefix) => portletLink(portlet, prefix),
  }));
}

/** A label cut after `length` characters and one more, as the menu always did. */
export function truncate(label: string, length: number): string {
  return label.length > length ? `${label.slice(0, length + 1)}...` : label;
}
