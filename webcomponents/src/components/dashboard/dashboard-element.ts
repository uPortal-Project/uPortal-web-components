import { css, html, LitElement, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { Catalog } from '../../lib/messages';
import { focusStyles, noticeStyles, problemNotice, statusNotice } from '../../lib/notice';
import { defaults, flag, restoreDefaults, text } from '../../lib/properties';
import { STATUS_TEXTS } from '../../lib/status-texts';
import { ResourceController } from '../../state/resource-controller';
import '../content-renderer';
import { SOURCE_PROPERTIES } from '../content-renderer/portlet-renderer';
import { loadDashboard, type Card, type Folder } from './dashboard-api';

const PROPERTIES = {
  layoutApiUrl: text('layout-api-url', '/uPortal/api/v4-3/dlm/layout.json'),
  layoutDocUrl: text('layout-doc-url', '/uPortal/api/layoutDoc'),
  regionName: text('region-name', 'dashboard'),
  useLayoutDocData: flag('use-layout-doc-data'),
  ...SOURCE_PROPERTIES,
};

const catalog = new Catalog({
  en: { ...STATUS_TEXTS.en, empty: 'no results found', maintenance: 'Out of Service' },
  fr: { ...STATUS_TEXTS.fr, empty: 'aucun résultat', maintenance: 'Hors service' },
  es: { ...STATUS_TEXTS.es, empty: 'sin resultados', maintenance: 'Fuera de servicio' },
});

/** What the two dashboards share: the portlets of a region of the user's layout. Slot `empty`. */
export abstract class DashboardElement extends LitElement {
  static override properties = PROPERTIES;

  declare layoutApiUrl: string;
  declare layoutDocUrl: string;
  declare regionName: string;
  declare useLayoutDocData: boolean;
  declare debug: boolean;
  declare tokenOrigins: string;
  declare contentOrigins: string;
  declare formOrigins: string;
  declare rawMarkup: boolean;
  declare customElements: string;

  readonly #folders = new ResourceController(this, loadDashboard);

  static override styles = [
    noticeStyles,
    focusStyles,
    css`
      .maintenance {
        display: flex;
        gap: 0.4em;
        align-items: center;
        justify-content: center;
        margin: 0;
        font-size: 1.5rem;
        font-weight: bold;
        text-align: center;
        color: var(--dash-carousel-maint-fg-color, #c00);
      }

      .maintenance svg {
        flex: none;
        width: 1.2em;
        height: 1.2em;
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES));
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    restoreDefaults(this, changed);
    this.#folders.request({
      layoutUrl: this.layoutApiUrl,
      layoutDocUrl: this.useLayoutDocData ? this.layoutDocUrl : undefined,
      regionName: this.regionName,
      debug: this.debug,
      tokenOrigins: this.tokenOrigins,
      contentOrigins: this.contentOrigins,
    });
  }

  protected abstract renderFolders(folders: readonly Folder[]): TemplateResult;

  protected override render(): TemplateResult {
    const { data, problem, isLoading } = this.#folders;
    return html`<div class="dashboard" tabindex="-1" data-retry-focus>
      ${statusNotice(isLoading ? catalog.text('status.loading') : '')}
      ${
        problem === undefined
          ? nothing
          : problemNotice(catalog, problem, () => {
              this.#folders.reload();
            })
      }
      ${
        data === undefined
          ? nothing
          : data.length === 0
            ? html`<slot name="empty"><p>${catalog.text('empty')}</p></slot>`
            : this.renderFolders(data)
      }
    </div>`;
  }

  protected renderCard({ url, widget, isInMaintenance, maintenanceMessage }: Card): TemplateResult {
    if (isInMaintenance) {
      return html`<div title=${maintenanceMessage ?? nothing}>
        <p class="maintenance">
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0m0 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1"></path>
            <path d="M7.1 5a.9.9 0 1 1 1.8 0l-.35 3.5a.55.55 0 0 1-1.1 0z"></path>
            <circle cx="8" cy="11" r="1"></circle>
          </svg>
          ${catalog.text('maintenance')}
        </p>
        ${
          maintenanceMessage === undefined
            ? nothing
            : html`<span class="visually-hidden">${maintenanceMessage}</span>`
        }
      </div>`;
    }
    return widget === undefined
      ? html`<content-portlet-renderer
          .portletHtmlUrl=${url}
          .debug=${this.debug}
          .tokenOrigins=${this.tokenOrigins}
          .contentOrigins=${this.contentOrigins}
          .formOrigins=${this.formOrigins}
          .rawMarkup=${this.rawMarkup}
          .customElements=${this.customElements}
        ></content-portlet-renderer>`
      : html`<content-widget-renderer
          .template=${widget.template}
          .config=${widget.config}
          .url=${widget.url}
          .type=${widget.type}
          .templateOrigin=${widget.origin}
          .debug=${this.debug}
          .tokenOrigins=${this.tokenOrigins}
          .contentOrigins=${this.contentOrigins}
          .formOrigins=${this.formOrigins}
          .rawMarkup=${this.rawMarkup}
          .customElements=${this.customElements}
        ></content-widget-renderer>`;
  }
}
