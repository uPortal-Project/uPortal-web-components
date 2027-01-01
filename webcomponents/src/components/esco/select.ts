import { css, html, type TemplateResult } from 'lit';
import { fieldValue } from '../../lib/guards';
import { catalog } from './texts';

/** The list of categories to filter by; "All categories" is the empty value. */
export function categorySelect(
  className: string,
  categories: readonly string[],
  selected: string,
  change: (category: string) => void,
): TemplateResult {
  return html`<select
    class=${className}
    aria-label=${catalog.text('message.filter.label')}
    .value=${selected}
    @change=${(event: Event) => {
      change(fieldValue(event));
    }}
  >
    <option value="">${catalog.text('message.filter.selectOption')}</option>
    ${categories.map(
      (category) =>
        html`<option value=${category} ?selected=${category === selected}>${category}</option>`,
    )}
  </select>`;
}

const ARROW =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 6'%3E%3Cpath d='M0 0h12L6 6z'/%3E%3C/svg%3E\")";

export const selectStyles = css`
  select {
    box-sizing: border-box;
    appearance: none;
    font: inherit;
    color: #212529;
    background: #fff no-repeat right 10px center / 12px 6px;
    text-overflow: ellipsis;
    cursor: pointer;
  }

  select:dir(rtl) {
    background-position-x: 10px;
  }

  .footer-categories,
  .grid-categories {
    width: 100%;
    max-width: 50rem;
    min-height: 38px;
    padding-block: 6px;
    padding-inline: 12px 28px;
    line-height: 1.5;
    border: 1px solid #6c757d;
    border-radius: 4px;
  }
`;

/** The arrow of a select, drawn like the old one; it is a style of its own to keep the URL whole. */
export const selectArrow = ARROW;
