# The esco elements

One file, `esco.js`, defines ten elements. uPortal-start's `admin-dashboard` portlet shows
`esco-content-grid` with the category Administration.

| Element                                                              | What it is                                                  |
| -------------------------------------------------------------------- | ----------------------------------------------------------- |
| `esco-content-grid`                                                  | Cards for the portlets of a registry address, with a search |
| `esco-content-grid-filter`                                           | The category filter of the page's grids, in another place   |
| `esco-content-menu`                                                  | The user, their favorites and a grid, on one page           |
| `esco-hamburger-menu`                                                | A button that opens an `esco-content-menu` over the page    |
| `esco-content-favorites`, `esco-content-user`, `esco-header-buttons` | The parts of the menu                                       |
| `esco-portlet-card`, `esco-action-favorites`, `esco-ellipsis`        | The parts of a card                                         |

A boolean attribute is false only when it is absent or `"false"`. Each attribute is also a property in
camel case. Properties without an attribute are for scripts.

## Attributes of the grid, the menu and the hamburger menu

| Attribute                                                                           | Default                                                                                               | Grid | Menus |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---- | ----- |
| `context-api-url`                                                                   | `/uPortal`                                                                                            | yes  | yes   |
| `portlet-api-url`                                                                   | `/uPortal/api/v4-3/dlm/portletRegistry.json`                                                          | yes  | yes   |
| `layout-api-url`                                                                    | `/uPortal/api/v4-3/dlm/layout.json`                                                                   | yes  | yes   |
| `favorite-api-url`                                                                  | `/uPortal/api/layout`                                                                                 | yes  | yes   |
| `user-info-api-url`                                                                 | `/uPortal/api/v5-1/userinfo`                                                                          | yes  | yes   |
| `token-origins`                                                                     | none: other origins that may have the ID token                                                        | yes  | yes   |
| `debug`                                                                             | `false`: sends no ID token and saves no favorites                                                     | yes  | yes   |
| `messages`                                                                          | none                                                                                                  | yes  | yes   |
| `card-hover-src`                                                                    | `none`, else `title`, `desc` or `description`                                                         | yes  | yes   |
| `heading`                                                                           | `All services`, in the page's language: the title, for a page that cannot fill the slot `header-left` | yes  |       |
| `portlet-card-size`                                                                 | `auto`, else `large`, `medium`, `small`, `smaller` or `custom`                                        | yes  |       |
| `hide-title`, `hide-action`, `show-footer-categories`, `portlet-background-is-dark` | `false`                                                                                               | yes  |       |
| `use-external-filter`                                                               | `true`                                                                                                | yes  |       |
| `background-color`                                                                  | `transparent`                                                                                         | yes  |       |
| `parent-screen-size`                                                                | `medium`                                                                                              | yes  |       |
| `default-org-logo`, `force-org-logo`                                                | none                                                                                                  |      | yes   |
| `organization-api-url`                                                              | none                                                                                                  |      | yes   |
| `sign-out-url`                                                                      | `/uPortal/Logout`                                                                                     |      | yes   |
| `user-info-portlet-url`, `switch-org-portlet-url`                                   | none                                                                                                  |      | yes   |
| `favorites-portlet-card-size`, `grid-portlet-card-size`                             | `auto`, else the sizes of `portlet-card-size`                                                         |      | yes   |
| `hide-action-mode`                                                                  | `auto` (hidden when narrow), else `always` or `never`                                                 |      | yes   |
| `show-favorites-in-slider`                                                          | `true`                                                                                                |      | yes   |
| `user-org-id-attribute-name`                                                        | `ESCOSIRENCourant[0]`                                                                                 |      | yes   |
| `user-all-orgs-id-attribute-name`                                                   | `ESCOSIREN`                                                                                           |      | yes   |
| `org-logo-url-attribute-name`                                                       | `otherAttributes.ESCOStructureLogo[0]`                                                                |      | yes   |

The grid has the properties `portlets`, `favorites` and `callAfterAction(fname, favorite)`. With them the
page keeps the lists, and the grid sends no requests for them. Give it a new array to change one:
adding to the array it has changes nothing. The menu has `isHidden` (attribute
`is-hidden`) and `callOnClose(event)`. When it has an `id`, its close button also hides the element
around it.

Attributes of the parts:

- `esco-action-favorites`: `chan-id`, `fname`, `is-favorite`, `favorite-api-url`,
  `user-info-api-url`, `token-origins`, `back-ground-is-dark`, `debug`; property `callOnToggleFav(fname, favorite)`.
- `esco-portlet-card`: `size`, `is-favorite`, `hide-action`, `back-ground-is-dark`,
  `icon-background-color`, `css-class`, `card-hover-src`, `favorite-api-url`, `user-info-api-url`,
  `token-origins`, `debug`; properties `portletDesc`, `callAfterAction(fname, favorite)` and `link` (`href`, `target`, `rel`).
- `esco-content-favorites`: `background-color`, `parent-screen-size`, `portlet-card-size`,
  `hide-action`, `use-swipper`, `context-api-url`, `favorite-api-url`, `user-info-api-url`, `token-origins`, `debug`;
  properties `portlets`, `favorites` and `callAfterAction(fname, favorite)`.
- `esco-content-user`: `parent-screen-size`, `switch-org-portlet-url`, `default-org-logo`,
  `force-org-logo`, `user-info-portlet-url`, `org-logo-url-attribute-name`; properties `userInfo`,
  `orgInfo` and `otherOrgs`.
- `esco-header-buttons`: `sign-out-url`; property `callOnClose(event)`.
- `esco-ellipsis`: `message`, `line-clamp`, `line-height`, `end-char`, `end-html` (its text, without
  markup).

## Slots

- Grid: `header-left` (title), `header-right` (search), `preamble` and `footer`.
- Menu: `header-buttons` and `content-user`.
- Hamburger menu: `menu-icon` and `menu-content`.

## Events

On `window`:

| Event                  | Detail              | Meaning                                        |
| ---------------------- | ------------------- | ---------------------------------------------- |
| `gridCategories`       | the categories      | A grid tells them when it has them or is asked |
| `gridNeedCategories`   | none                | Asks the grids for them                        |
| `gridCategoryFilter`   | a category or `''`  | The grids filter by it                         |
| `gridFavoritesUpdated` | an id of the sender | A favorite changed; other grids read again     |

`esco-action-favorites` dispatches `is-favorite`, with the new value in an array, when the portal has
saved it.

## CSS variables

Grid: `--content-grid-flex-grid-justify` and `--content-griditem-margin`. Cards:
`--content-gridcard-icon-display`, `--content-gridcard-title-display` and
`--content-gridcard-description-display`. Cards of size `custom`: `--content-gridcard-` with `size-w`,
`size-h`, `padding`, `border`, `border-radius`, `bg-color`, `shadow`, `shadow-hover`, `icon-size`,
`title-fontsize` and `description-fontsize`. Star: `--action-favorites-normal-icon-color` and
`--action-favorites-dark-background-icon-color`.

## Requests

Each goes with the session cookie and `Authorization: Bearer <token>`, the token of
`GET user-info-api-url`. Requests that start together share one token.

The token goes to the page's own origin and to the origins in `token-origins`. A request to any other
origin goes without it. `token-origins` lists `https` origins separated by spaces, each written as
`https://api.example.edu` or `https://api.example.edu:8443`: without a path, a final slash or a wildcard.
Any other entry has no effect, and the console says so.

- `GET portlet-api-url` for the cards. A portlet in several categories is one card. Cards with the
  publishing parameter `escoMenuOrder` come first, by that number, and then the others by title. A
  card links to `alternativeMaximizedLink` in a new tab, else to `context-api-url`, `/p/` and the
  fname.
- `GET layout-api-url` for the favorites and their order.
- `POST favorite-api-url?action=addFavorite&channelId=<id>`, or `removeFavorite`. The star changes when
  the portal has answered.
- Menu only: `GET organization-api-url?ids=<ids>` when the site has such an API. The ids, the current
  organization and its logo are at the paths in the three `-attribute-name` attributes.

## Texts

English and French, by `<html lang>`, else by the browser's languages. The `messages` attribute
replaces texts for every esco element of the page:

```html
<esco-content-grid
  messages='[{ "locales": ["en", "en-US"],
    "messages": { "message": { "favorites": { "add": "Star it" } } } }]'
></esco-content-grid>
```

The keys are in `src/components/esco/texts.ts`.

## Keyboard

Each card is one link and one star. The search and the category filter are form fields; on a narrow
grid a button opens them over the title, and closing it clears them. When a favorite is removed and its
card goes away, the focus goes to the next one. The hamburger menu opens a dialog: the focus goes to its close
button and stays inside, Escape closes it, and the focus goes back to the button.

## What the grid shows without cards

| State                                                  | What it shows                                  |
| ------------------------------------------------------ | ---------------------------------------------- |
| The portal has not answered                            | "Loading…"                                     |
| The registry is empty                                  | "There are no services here."                  |
| Nothing matches the search                             | "No service matches."                          |
| The registry fails, or a request takes over 30 seconds | A message and "Try again"                      |
| Nobody is signed in (401)                              | "Sign in to see this content." and "Try again" |
| A favorite is not saved                                | "Not saved. Try again." at the star            |

The menu shows the same messages in place of its services, and its buttons stay.

## Changes in version 2

- One file without Vue. It can be a module or a plain script, and needs no Font Awesome on the page.
- `messages` works as an attribute, and `esco-portlet-card` outside a grid.
- A mouse can drag the row of favorites, and a finger can swipe it.
- A grid reads the favorites again when another one changes them.
- The search leaves the focus where it is when the page opens, and keeps its text.
- The menu has its loading indicator inside, and can be closed while it loads.
- `esco-hamburger-menu` is a dialog, and shows `menu-content` in it.
- The user's ID token goes to the page's own origin. Another one gets it when `token-origins` names it.
- Descriptions, `message` and `end-html` are plain text. Links are `http`, `https`, `mailto`, `tel` or
  relative addresses.
- A text that is cut is whole for a screen reader.
- Slotted content is the page's own, so the page's styles apply to it.
- The order of the cards is that of the publishing parameter `escoMenuOrder` alone.
