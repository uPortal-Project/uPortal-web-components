import { css, html, LitElement, type PropertyValues, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import { Markup } from '../../lib/markup';
import { Catalog } from '../../lib/messages';
import { focusStyles, noticeStyles, problemNotice, statusNotice } from '../../lib/notice';
import { fetchContent } from '../../lib/portal-api';
import { defaults, flag, restoreDefaults, text } from '../../lib/properties';
import { STATUS_TEXTS } from '../../lib/status-texts';
import { ResourceController } from '../../state/resource-controller';

export const USER_INFO_URL = '/uPortal/api/v5-1/userinfo';

/** Where a renderer gets its content, and what it may do with it. */
export const SOURCE_PROPERTIES = {
  debug: flag('debug'),
  tokenOrigins: text('token-origins'),
  contentOrigins: text('content-origins'),
  formOrigins: text('form-origins'),
  rawMarkup: flag('raw-markup'),
  customElements: text('custom-elements'),
};

const PROPERTIES = { portletHtmlUrl: text('portlet-html-url'), ...SOURCE_PROPERTIES };

export const catalog = new Catalog(STATUS_TEXTS);

export type ContentRequest = Omit<Parameters<typeof fetchContent>[0], 'signal' | 'method'>;

/** Loads content by the rules of {@link SOURCE_PROPERTIES}. */
export function loadContent(
  request: ContentRequest,
  signal: AbortSignal,
): ReturnType<typeof fetchContent> {
  return fetchContent({ ...request, signal });
}

/** Content from elsewhere stays inside its box, whatever its styles place where. */
export const contentStyles = css`
  .foreign-content {
    position: relative;
    contain: layout paint style;
    overflow: auto hidden;
    overflow-wrap: break-word;
  }

  .foreign-content img {
    max-width: 100%;
  }
`;

/**
 * `<content-portlet-renderer>`: the markup of a portlet, from an address such as the portal's
 * `/uPortal/api/v4-3/portlet/<fname>.html`. It is cleaned, unless the page sets `raw-markup`.
 */
export class PortletRenderer extends LitElement {
  static override properties = PROPERTIES;

  declare portletHtmlUrl: string;
  declare debug: boolean;
  declare tokenOrigins: string;
  declare contentOrigins: string;
  declare formOrigins: string;
  declare rawMarkup: boolean;
  declare customElements: string;

  readonly #portlet = new ResourceController(this, loadContent);
  readonly #markup = new Markup(this, () => catalog.text('status.failed'));

  static override styles = [noticeStyles, focusStyles, contentStyles];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES));
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    restoreDefaults(this, changed);
    if (this.portletHtmlUrl) {
      this.#portlet.request({
        url: this.portletHtmlUrl,
        userInfoUrl: this.debug ? undefined : USER_INFO_URL,
        tokenOrigins: this.tokenOrigins,
        contentOrigins: this.contentOrigins,
      });
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const data = this.portletHtmlUrl ? this.#portlet.data : undefined;
    this.#markup.show(data?.text ?? '', {
      isRaw: this.rawMarkup,
      isOwn: data?.isOwn ?? true,
      formOrigins: this.formOrigins,
      customElements: this.customElements,
    });
  }

  protected override render(): TemplateResult {
    const hasAddress = this.portletHtmlUrl !== '';
    const problem = hasAddress ? this.#portlet.problem : undefined;
    const isLoading = hasAddress && this.#portlet.isLoading;
    return html`<div tabindex="-1" data-retry-focus>
      ${statusNotice(isLoading ? catalog.text('status.loading') : '')}
      ${
        problem === undefined
          ? html`<div class="foreign-content"></div>`
          : problemNotice(catalog, problem, () => {
              this.#portlet.reload();
            })
      }
    </div>`;
  }
}

define('content-portlet-renderer', PortletRenderer);

declare global {
  interface HTMLElementTagNameMap {
    'content-portlet-renderer': PortletRenderer;
  }
}
