import { css, html, nothing, type TemplateResult } from 'lit';
import { define } from '../../lib/define';
import * as icons from '../../lib/icons';
import { data, defaults, text } from '../../lib/properties';
import { safeUrl } from '../../lib/safe-url';
import { SIGN_OUT_URL } from './esco-api';
import { EscoElement } from './esco-element';

const PROPERTIES = {
  signOutUrl: text('sign-out-url', SIGN_OUT_URL),
  callOnClose: data<(event: Event) => void>(() => undefined),
};

/** `<esco-header-buttons>`: a button that calls `callOnClose`, and a link to sign out. */
export class EscoHeaderButtons extends EscoElement {
  static override properties = { ...EscoElement.properties, ...PROPERTIES };

  declare signOutUrl: string;
  declare callOnClose: (event: Event) => void;

  static override styles = [
    ...EscoElement.styles,
    css`
      .content-menu-header-buttons {
        display: flex;
        justify-content: space-between;
        padding: 1em 1em 0;
      }

      button,
      a {
        display: grid;
        width: 32px;
        height: 32px;
        padding: 0;
        color: white;
        background-color: transparent;
        border: none;
        border-radius: 4px;
        cursor: pointer;
      }

      .signout:dir(rtl) svg {
        scale: -1 1;
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES));
  }

  /** Puts the focus on the button that closes the menu. */
  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector('button')?.focus(options);
  }

  protected override render(): TemplateResult {
    const close = this.msg('buttons.menuClose');
    const signOut = this.msg('buttons.logout');
    return html`<div class="content-menu-header-buttons">
      <button
        type="button"
        class="content-menu-close"
        title=${close}
        aria-label=${close}
        @click=${(event: Event) => {
          this.callOnClose(event);
        }}
      >
        ${icons.close}
      </button>
      <a
        class="signout"
        href=${safeUrl(this.signOutUrl) ?? nothing}
        title=${signOut}
        aria-label=${signOut}
        >${icons.signOut}</a
      >
    </div>`;
  }
}

define('esco-header-buttons', EscoHeaderButtons);
