import { css, html, nothing, type TemplateResult } from 'lit';
import { textIn } from '../../lib/guards';
import { define } from '../../lib/define';
import * as icons from '../../lib/icons';
import { choice, data, defaults, text } from '../../lib/properties';
import { cssUrl, safeUrl } from '../../lib/safe-url';
import { styles } from '../../lib/styles';
import { organizationLogo, type Organization, type UserInfo } from './esco-api';
import { EscoElement } from './esco-element';
import { isSmall, SCREEN_SIZES, type ScreenSize } from './sizes';

const PROPERTIES = {
  parentScreenSize: choice<ScreenSize>('parent-screen-size', SCREEN_SIZES, 'medium'),
  switchOrgPortletUrl: text('switch-org-portlet-url', '/uPortal/p/switchStruct/'),
  defaultOrgLogo: text('default-org-logo'),
  forceOrgLogo: text('force-org-logo'),
  userInfoPortletUrl: text('user-info-portlet-url'),
  orgLogoUrlAttributeName: text(
    'org-logo-url-attribute-name',
    'otherAttributes.ESCOStructureLogo[0]',
  ),
  orgInfo: data<Organization>({}),
  otherOrgs: data<readonly Organization[]>([]),
  userInfo: data<UserInfo>({}),
};

/** A picture with a dark veil, so white text on it can be read. */
export function veiled(picture: string): string {
  return `linear-gradient(0deg, rgb(0 0 0 / 45%), rgb(0 0 0 / 45%)), ${cssUrl(picture)}`;
}

/** `<esco-content-user>`: the user's picture and name, and their organization's logo and name. */
export class EscoContentUser extends EscoElement {
  static override properties = { ...EscoElement.properties, ...PROPERTIES };

  declare parentScreenSize: ScreenSize;
  declare switchOrgPortletUrl: string;
  declare defaultOrgLogo: string;
  declare forceOrgLogo: string;
  declare userInfoPortletUrl: string;
  declare orgLogoUrlAttributeName: string;
  declare orgInfo: Organization;
  declare otherOrgs: readonly Organization[];
  declare userInfo: UserInfo;

  static override styles = [
    ...EscoElement.styles,
    css`
      .content-user {
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        width: 350px;
        height: 100%;
        font-size: 14px;
        color: white;
      }

      .org-img {
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: center;
        margin-top: 15px;
      }

      .org-img img {
        width: 270px;
        height: auto;
        border-radius: 10px;
      }

      .user-info {
        display: flex;
        align-items: center;
        height: 54px;
        margin: 25px 0;
        background-color: rgb(0 0 0 / 70%);
        border-start-end-radius: 27px;
        border-end-end-radius: 27px;
      }

      .user-avatar {
        flex: none;
        margin: 0 15px;
      }

      .user-avatar :is(img, svg, a) {
        display: block;
        width: 68px;
        height: 68px;
        border-radius: 50%;
      }

      .user-avatar svg {
        color: white;
        background-color: #6b6b6b;
      }

      .wrapper-info {
        flex: 1;
        min-width: 0;
      }

      .wrapper-info > div {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .user-name {
        font-weight: bold;
      }

      .other-orgs {
        flex: none;
        width: 24px;
        height: 24px;
        margin: 0 15px;
        color: white;
      }

      :is(.small, .smaller).content-user {
        width: 100%;
        min-height: 150px;
        background-position: center;
        background-repeat: no-repeat;
        background-size: cover;
      }

      :is(.small, .smaller) .org-img {
        display: none;
      }

      :is(.small, .smaller) .user-info {
        margin: 15px 0;
        border-radius: 0;
      }
    `,
  ];

  constructor() {
    super();
    Object.assign(this, defaults(PROPERTIES));
  }

  protected override render(): TemplateResult {
    const name = textIn(this.userInfo['name']) ?? '';
    const organization = textIn(this.orgInfo['displayName']) ?? '';
    const logo =
      this.forceOrgLogo ||
      organizationLogo(this.orgInfo, this.orgLogoUrlAttributeName) ||
      this.defaultOrgLogo;
    const background = isSmall(this.parentScreenSize) && logo ? veiled(logo) : undefined;
    return html`<section
      class="content-user ${this.parentScreenSize}"
      ${styles({ 'background-image': background })}
    >
      <div class="org-img">
        ${logo ? html`<img src=${logo} title=${organization} alt=${organization} />` : nothing}
      </div>
      <div class="user-info">
        <div class="user-avatar">${this.#renderAvatar()}</div>
        <div class="wrapper-info">
          <div class="user-name" title=${name}>${name}</div>
          <div class="user-org" title=${organization}>${organization}</div>
        </div>
        ${this.otherOrgs.length > 1 ? this.#renderSwitch() : nothing}
      </div>
    </section>`;
  }

  #renderAvatar(): TemplateResult {
    const picture = textIn(this.userInfo['picture']);
    const image = picture ? html`<img src=${picture} alt="" />` : html`${icons.user}`;
    const href = safeUrl(this.userInfoPortletUrl);
    const label = this.msg('userInfoPortletUrl.title');
    return href === undefined
      ? image
      : html`<a href=${href} title=${label} aria-label=${label}>${image}</a>`;
  }

  #renderSwitch(): TemplateResult | typeof nothing {
    const href = safeUrl(this.switchOrgPortletUrl);
    const label = this.msg('userChangeEtabUrl.title');
    return href === undefined
      ? nothing
      : html`<a class="other-orgs" href=${href} title=${label} aria-label=${label}
          >${icons.exchange}</a
        >`;
  }
}

define('esco-content-user', EscoContentUser);
