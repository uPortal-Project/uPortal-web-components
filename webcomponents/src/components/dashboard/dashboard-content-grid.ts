import { css, html, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import type { Folder } from './dashboard-api';
import { DashboardElement } from './dashboard-element';

/** `<dashboard-content-grid>`: the portlets of a region of the user's layout, as cards in rows. */
export class DashboardContentGrid extends DashboardElement {
  static override styles = [
    ...DashboardElement.styles,
    css`
      .card-list {
        display: var(--dcg-container-flex, flex);
        flex-flow: var(--dcg-container-flex-flow, row wrap);
        align-items: stretch;
        justify-content: var(--dcg-container-justify, center);
      }

      .card-container {
        display: flex;
        flex: var(--dcg-card-flex, 1 0 33%);
        flex-direction: column;
        box-sizing: border-box;
        min-width: 0;
        padding: var(--dcg-card-spacing, 8px);
      }

      .card {
        flex: 1 0 auto;
        box-sizing: border-box;
        min-width: 0;
        overflow-wrap: break-word;
        background-color: var(--dcg-card-bg-color, white);
        background-clip: border-box;
        border: var(--dcg-card-border, 1px solid rgb(0 0 0 / 12.5%));
        border-radius: var(--dcg-card-border-radius, 0.25rem);
      }

      .card-body {
        padding: var(--dcg-card-body-padding, 1.25rem);
      }

      @media (max-width: 767.98px) {
        .card-container {
          flex: 1 1 100%;
        }
      }
    `,
  ];

  protected override renderFolders(folders: readonly Folder[]): TemplateResult {
    return html`<div class="card-list">
      ${folders.flatMap(({ cards }) =>
        cards.map(
          (card) =>
            html`<div class="card-container">
              <div class="card"><div class="card-body">${this.renderCard(card)}</div></div>
            </div>`,
        ),
      )}
    </div>`;
  }
}

define('dashboard-content-grid', DashboardContentGrid);

declare global {
  interface HTMLElementTagNameMap {
    'dashboard-content-grid': DashboardContentGrid;
  }
}
