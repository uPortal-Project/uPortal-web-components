import { parseUrl } from '../../lib/parse-url';
import { plainText } from '../../lib/plain-text';
import { fetchJson, fetchText } from '../../lib/portal-api';
import { parameter, portletLink, readRegistry } from '../../lib/registry';
import { readFeed } from './feed';

export interface CarouselItem {
  readonly title: string;
  readonly description: string;
  /** Describes the picture, and is the caption of a hero slide. */
  readonly altText: string;
  readonly destinationUrl: string;
  readonly imageUrl: string | undefined;
}

export type SourceType = 'rss' | 'authenticated-rss' | 'portlet';

export interface CarouselRequest {
  readonly type: SourceType;
  readonly source: string;
  readonly tokenOrigins?: string;
}

const USER_INFO_URL = '/uPortal/api/v5-1/userinfo';
const PORTLET_PREFIX = '/uPortal/p/';

/**
 * The address of a picture in a feed. A feed of another site has its own pictures or those of a third
 * one; it has none of this site.
 */
function feedImage(image: string | undefined, source: string): string | undefined {
  const { origin } = location;
  const feed = new URL(source, document.baseURI);
  const address = image === undefined ? undefined : parseUrl(image, feed);
  if (address === undefined || feed.origin === origin) {
    return image;
  }
  return address.origin === origin ? undefined : address.href;
}

/** The items at a source. A public feed is read without the user's ID token. */
export async function loadItems(
  { type, source, tokenOrigins = '' }: CarouselRequest,
  signal: AbortSignal,
): Promise<CarouselItem[]> {
  if (type !== 'portlet') {
    const userInfoUrl = type === 'rss' ? undefined : USER_INFO_URL;
    const xml = await fetchText({ url: source, userInfoUrl, tokenOrigins, signal });
    return readFeed(xml, (image) => feedImage(image, source));
  }
  const body = await fetchJson({ url: source, userInfoUrl: USER_INFO_URL, tokenOrigins, signal });
  return readRegistry(body).map((portlet) => {
    const description = plainText(portlet.description ?? '');
    return {
      title: portlet.title,
      description,
      altText: portlet.parameters?.['iconUrl']?.description || description,
      destinationUrl: portletLink(portlet, PORTLET_PREFIX).href ?? '',
      imageUrl: parameter(portlet, 'iconUrl'),
    };
  });
}
