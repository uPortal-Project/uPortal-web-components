# waffle-menu

A button that opens a menu of applications: the portlets of a registry address.
uPortal-start's `waffle-menu` portlet shows the category Quicklinks in the page header.

## Attributes

| Attribute               | Default                                      | Meaning                                      |
| ----------------------- | -------------------------------------------- | -------------------------------------------- |
| `url`                   | `/uPortal/api/v4-3/dlm/portletRegistry.json` | The registry, with a category if wanted      |
| `oidc-url`              | `/uPortal/api/v5-1/userinfo`                 | Where the user's ID token comes from         |
| `token-origins`         | none                                         | Other origins that may have the ID token     |
| `context-portlet-url`   | `/uPortal/p/`                                | Goes before the fname in a portlet's address |
| `button-label`          | `Waffle Menu`, or its French or Spanish      | The button's name                            |
| `button-color`          | `#fff`                                       | The color of the icon                        |
| `menu-background-color` | `#fff`                                       | The background of the menu                   |
| `default-icon`          | a Tango icon of the resource server          | For portlets without an icon                 |
| `truncate-length`       | `50`                                         | A longer label is cut and ends in `...`      |
| `debug`                 | `false`                                      | Sends no ID token                            |

Each attribute is also a property in camel case (`buttonColor`).

Slots: `header` above the entries and `footer` below them.

CSS variables: `--waffle-menu-header-footer-bg-color` (`#eee`),
`--waffle-menu-header-footer-link-color` (`#000`) and `--waffle-menu-header-footer-link-hover-color`
(`#555`).

It dispatches no events.

## Requests

When it is on the page: `GET oidc-url` with the portal's cookie, also to a portal on another origin, then
`GET url` with `Authorization: Bearer <token>` and the cookie. Each portlet is an entry once, in the registry's
order, however many categories list it.

- The label is the publishing parameter `waffleLabel`, else the title.
- The icon is `waffleIconUrl`, else `iconUrl`, else `default-icon`.
- The link is `alternativeMaximizedLink` in a new tab, else `context-portlet-url` and the fname.

The token goes to the page's own origin and to the origins in `token-origins`. A request to any other
origin goes without it. `token-origins` lists `https` origins separated by spaces, each written as
`https://api.example.edu` or `https://api.example.edu:8443`: without a path, a final slash or a wildcard.
Any other entry has no effect, and the console says so.

## Keyboard

Enter and Space open and close the menu from its button (`aria-expanded`). Tab moves through the
entries. Escape closes the menu and puts the focus on the button. A click outside closes it, and so
does moving the focus on past it.

## What it shows without entries

| State                                                  | What it shows                                  |
| ------------------------------------------------------ | ---------------------------------------------- |
| The portal has not answered                            | "Loading…", then the entries                   |
| The registry is empty                                  | "There are no applications here."              |
| The registry fails, or a request takes over 30 seconds | A message and "Try again"                      |
| Nobody is signed in (401)                              | "Sign in to see this content." and "Try again" |

## Changes in version 2

- One file without Vue. It can be a module or a plain script.
- Messages for the states above, in English, French and Spanish.
- The bars of the header and footer are there when the page fills their slots.
- A cut label has the whole one as its hover text.
- The menu stays inside a narrow window and grows with large text. Its text follows `--up-rem-scale`, which
  uPortal 6's skin sets.
- A `url` that a script changes is read again.
- The user's ID token goes to the page's own origin. Another one gets it when `token-origins` names it.
- Links are `http`, `https`, `mailto`, `tel` or relative addresses.
