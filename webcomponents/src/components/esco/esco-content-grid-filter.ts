import { css, unsafeCSS, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import { detailOf, listIn } from '../../lib/guards';
import { EscoElement } from './esco-element';
import { categorySelect, selectArrow, selectStyles } from './select';

/** `<esco-content-grid-filter>`: the category filter of the page's grids, anywhere on the page. */
export class EscoContentGridFilter extends EscoElement {
  static override properties = {
    ...EscoElement.properties,
    categories: { state: true },
    category: { state: true },
  };

  declare private categories: readonly string[];
  declare private category: string;

  static override styles = [
    ...EscoElement.styles,
    selectStyles,
    css`
      select {
        background-image: ${unsafeCSS(selectArrow)};
      }
    `,
  ];

  constructor() {
    super();
    this.categories = [];
    this.category = '';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('gridCategories', this.#onCategories);
    // A grid that loads later tells its categories by itself
    window.dispatchEvent(new Event('gridNeedCategories'));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('gridCategories', this.#onCategories);
  }

  protected override render(): TemplateResult {
    return categorySelect('grid-categories', this.categories, this.category, (category) => {
      this.category = category;
      window.dispatchEvent(
        new CustomEvent('gridCategoryFilter', { bubbles: true, detail: category }),
      );
    });
  }

  readonly #onCategories = (event: Event): void => {
    this.categories = listIn(detailOf(event)).filter((category) => typeof category === 'string');
  };
}

define('esco-content-grid-filter', EscoContentGridFilter);
