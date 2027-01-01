import { plainText } from '../../lib/plain-text';
import type { CarouselItem } from './carousel-api';

const MEDIA = 'http://search.yahoo.com/mrss/';

/** The text of an item's own element, such as its title. */
function textOf(item: Element, name: string): string {
  const child = [...item.children].find((element) => element.nodeName === name);
  return child?.textContent.trim() ?? '';
}

/** The address of an item's picture: its media:content, else its first image enclosure. */
function imageOf(item: Element): string | undefined {
  const media = item.getElementsByTagNameNS(MEDIA, 'content')[0];
  const enclosure = [...item.querySelectorAll('enclosure')].find((element) =>
    element.getAttribute('type')?.includes('image'),
  );
  return (media?.getAttribute('url') ?? enclosure?.getAttribute('url')) || undefined;
}

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'text/xml');

const XML_ENTITIES = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);

/**
 * A feed with two common mistakes put right: names of HTML entities, which XML does not know, and
 * prefixes that are used without a declaration.
 */
function repaired(xml: string): string {
  const text = xml.replaceAll(
    /<!\[CDATA\[[\s\S]*?\]\]>|&([a-z][a-z\d]*);/gi,
    (match: string, name: string | undefined) => {
      if (name === undefined || XML_ENTITIES.has(name)) {
        return match;
      }
      const { body } = new DOMParser().parseFromString(match, 'text/html');
      return body.textContent.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    },
  );
  const used = new Set([...text.matchAll(/<([\w-]+):/g)].map(([, prefix]) => prefix ?? ''));
  const missing = [...used].filter((prefix) => !text.includes(`xmlns:${prefix}=`));
  const declarations = missing.map(
    (prefix) => ` xmlns:${prefix}="${prefix === 'media' ? MEDIA : `urn:${prefix}`}"`,
  );
  return text.replace(/<rss\b/, (root) => root + declarations.join(''));
}

/** The items of an RSS 2.0 feed. `image` can change or drop the address of a picture. */
export function readFeed(
  xml: string,
  image: (url: string | undefined) => string | undefined = (url) => url,
): CarouselItem[] {
  let document = parse(xml.trim());
  // Without the end of its last CDATA section there is nothing to put right
  const isWhole = xml.lastIndexOf('<![CDATA[') <= xml.lastIndexOf(']]>');
  if (document.querySelector('parsererror') && isWhole) {
    document = parse(repaired(xml.trim()));
  }
  if (document.querySelector('parsererror') || !document.querySelector('channel')) {
    throw new TypeError('the answer is not an RSS feed');
  }
  return [...document.querySelectorAll('channel > item')].map((item) => {
    const title = textOf(item, 'title');
    const description = plainText(textOf(item, 'description'));
    return {
      title,
      description,
      altText: [title, description].filter(Boolean).join(' - '),
      destinationUrl: textOf(item, 'link'),
      imageUrl: image(imageOf(item)),
    };
  });
}
