import { css, html, LitElement, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import * as icons from '../../lib/icons';
import { isObject, listIn, textIn } from '../../lib/guards';
import { Catalog } from '../../lib/messages';
import { focusStyles, noticeStyles, problemNotice, statusNotice } from '../../lib/notice';
import { fetchJson } from '../../lib/portal-api';
import { defaults, restoreDefaults, text } from '../../lib/properties';
import { safeUrl } from '../../lib/safe-url';
import { STATUS_TEXTS } from '../../lib/status-texts';
import { ResourceController } from '../../state/resource-controller';

interface Topic {
  readonly title: string;
  readonly links: readonly { readonly title: string; readonly href: string | undefined }[];
}

const PROPERTIES = { linkDataUrl: text('link-data-url'), label: text('label') };

const catalog = new Catalog({
  en: { ...STATUS_TEXTS.en, label: 'Links', empty: 'There are no links here.' },
  fr: { ...STATUS_TEXTS.fr, label: 'Liens', empty: 'Il n’y a pas de lien ici.' },
  es: { ...STATUS_TEXTS.es, label: 'Enlaces', empty: 'No hay enlaces aquí.' },
});

/** A title, which can be a number in the file. */
const titleIn = (value: unknown) => textIn(typeof value === 'number' ? String(value) : value);

/** The topics of a JSON file of the site. It is read without the user's ID token. */
async function loadTopics(
  { url }: { readonly url: string },
  signal: AbortSignal,
): Promise<Topic[]> {
  const body = await fetchJson({ url, userInfoUrl: undefined, signal });
  if (!isObject(body)) {
    throw new TypeError('the link data is not an object');
  }
  return listIn(body['topics'])
    .filter(isObject)
    .map((topic) => ({
      title: titleIn(topic['title']) ?? '',
      links: listIn(topic['links'])
        .filter(isObject)
        .map((link) => {
          const href = safeUrl(textIn(link['url']));
          return { title: titleIn(link['title']) ?? href ?? '', href };
        }),
    }));
}

/** `<sidebar-nav>`: topics with links, from a JSON file. Each topic opens and closes by itself. */
export class SidebarNav extends LitElement {
  static override properties = { ...PROPERTIES, open: { state: true } };

  declare linkDataUrl: string;
  /** The name of the navigation, for a page with more than one. */
  declare label: string;
  /** The numbers of the open topics. */
  declare private open: ReadonlySet<number>;

  readonly #topics = new ResourceController(this, loadTopics);

  static override styles = [
    noticeStyles,
    focusStyles,
    css`
      nav {
        margin-bottom: 15px;
      }

      .accordion {
        background-color: #fff;
        border: 1px solid #dfdfdf;
        border-radius: 5px;
      }

      .header {
        display: flex;
        gap: 10px;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        padding: 15px;
        font: inherit;
        color: #042158;
        text-align: start;
        background-color: #b2c6db;
        border: none;
        cursor: pointer;
      }

      .header:hover {
        text-decoration: underline;
      }

      .header svg {
        flex: none;
        width: 0.9em;
        height: 0.9em;
        transition: rotate 350ms;
      }

      .header[aria-expanded='true'] svg {
        rotate: 180deg;
      }

      .content {
        display: grid;
        grid-template-rows: 0fr;
        visibility: hidden;
        transition:
          grid-template-rows 350ms,
          visibility 350ms;
      }

      .content.open {
        grid-template-rows: 1fr;
        visibility: visible;
        /* The keyboard can go on to the links at once */
        transition: grid-template-rows 350ms;
      }

      ul {
        min-height: 0;
        margin: 0;
        padding: 0 20px;
        overflow: hidden;
        list-style: none;
      }

      li {
        padding: 10px 15px;
        border-bottom: 1px solid #bfbfbf;
      }

      li:first-child {
        margin-top: 20px;
      }

      li:last-child {
        margin-bottom: 20px;
      }

      a {
        color: #042158;
        text-decoration: none;
      }

      a[href]:hover {
        text-decoration: underline;
      }

      @media (prefers-reduced-motion: reduce) {
        .content,
        .content.open,
        .header svg {
          transition: none;
        }
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES), { open: new Set() });
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    restoreDefaults(this, changed);
    if (changed.has('linkDataUrl')) {
      this.open = new Set();
    }
    if (this.linkDataUrl) {
      this.#topics.request({ url: this.linkDataUrl });
    } else if (changed.has('linkDataUrl')) {
      console.error('sidebar-nav: the attribute link-data-url is missing');
    }
  }

  protected override render(): TemplateResult | typeof nothing {
    const { data, problem } = this.#topics;
    if (!this.linkDataUrl) {
      return nothing;
    }
    const isLoading = data === undefined && problem === undefined;
    const isEmpty = data?.length === 0;
    return html`<nav
      aria-label=${this.label || catalog.text('label')}
      tabindex="-1"
      data-retry-focus
    >
      ${statusNotice(isLoading ? catalog.text('status.loading') : isEmpty ? catalog.text('empty') : '')}
      ${
        problem === undefined
          ? nothing
          : problemNotice(catalog, problem, () => {
              this.#topics.reload();
            })
      }
      ${data?.map((topic, index) => this.#renderTopic(topic, index))}
    </nav>`;
  }

  #renderTopic({ title, links }: Topic, index: number): TemplateResult {
    const isOpen = this.open.has(index);
    return html`<div class="accordion">
      <button
        type="button"
        class="header"
        aria-expanded=${isOpen ? 'true' : 'false'}
        aria-controls="topic-${index}"
        @click=${() => {
          const open = new Set(this.open);
          if (!open.delete(index)) {
            open.add(index);
          }
          this.open = open;
        }}
      >
        <span>${title || catalog.text('label')}</span>${icons.chevronDown}
      </button>
      <div id="topic-${index}" class="content ${isOpen ? 'open' : ''}">
        <ul role="list">
          ${links.map((link) => html`<li><a href=${link.href ?? nothing}>${link.title}</a></li>`)}
        </ul>
      </div>
    </div>`;
  }
}

define('sidebar-nav', SidebarNav);

declare global {
  interface HTMLElementTagNameMap {
    'sidebar-nav': SidebarNav;
  }
}
