# uPortal's site web components

Components for portal pages, written with Lit and TypeScript. They
replace the Vue 2 packages of the same names, up to version 1.40, and keep their elements, attributes,
slots, events and CSS variables.

| Package and file                          | Elements                                                | Behavior                                                 |
| ----------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------- |
| `waffle-menu`                             | `waffle-menu`                                           | [docs/waffle-menu.md](docs/waffle-menu.md)               |
| `content-carousel`                        | `content-carousel`                                      | [docs/content-carousel.md](docs/content-carousel.md)     |
| `esco-content-menu`, file `esco.js`       | `esco-content-menu`, `esco-content-grid` and eight more | [docs/esco-content-menu.md](docs/esco-content-menu.md)   |
| `user-profile-menu`                       | `user-profile-menu`                                     | [docs/user-profile-menu.md](docs/user-profile-menu.md)   |
| `eyebrow-user-info`                       | `eyebrow-user-info`                                     | [docs/eyebrow-user-info.md](docs/eyebrow-user-info.md)   |
| `sidebar-nav`                             | `sidebar-nav`                                           | [docs/sidebar-nav.md](docs/sidebar-nav.md)               |
| `content-renderer`, file `content.js`     | `content-portlet-renderer`, `content-widget-renderer`   | [docs/content-renderer.md](docs/content-renderer.md)     |
| `dashboard-carousel`, file `dashboard.js` | `dashboard-carousel`, `dashboard-content-grid`          | [docs/dashboard-carousel.md](docs/dashboard-carousel.md) |

Each file defines its elements when it loads and needs nothing before it: no Vue, no font and no
style sheet. Load it as a module:

```html
<script type="module" src="/path/to/waffle-menu.js"></script>
<waffle-menu url="/uPortal/api/v4-3/dlm/portletRegistry.json?category=Quicklinks"></waffle-menu>
```

The files have no imports or exports, so `<script src="..." defer>`, as pages have it for the Vue 2
bundles, works as well, and loading a file twice does no harm. The Vue script beside it can go.

They need Chrome or Edge 120, Firefox 115 or Safari 16.4, or a later version. uPortal 6's own
components, on the same page, need Chrome or Edge 123, Firefox 120 or Safari 17.5.

## Work on them

The stack is that of uPortal's own components (`uPortal-webcomponents` and ADR 0013 in uPortal):
Lit 3, XState 5, Vite+ and Vitest. This directory has its own `package.json` and is not one of the
Lerna packages.

```sh
npm ci
npm run check     # format, lint and types (npm run fix corrects what it can)
npm test          # unit, browser and model-based tests, 90 % coverage of each file
npm run test:engines  # the browser tests in Firefox and WebKit
npm run build     # build/dist
npm run package   # build/packages, the npm packages
npm run legacy    # the Vue 2 bundles, for the contract tests
npm run e2e       # Playwright: Chromium, Firefox, WebKit and a phone
```

`PLAYWRIGHT_CHROMIUM=/path/to/chrome` uses an installed Chromium.

- `src/lib` and `src/state` hold what the components share: requests as the user, the portlet
  registry, texts, the slider, and the state machine of data that is read from the portal.
- `e2e/*.contract.spec.ts` is what a site relies on. It runs on the Vue 2 bundles (project
  `legacy`) and on the new files. A change that needs a change there changes what sites see.
- `e2e/*.spec.ts` covers what only the new files do, with axe in each state.

Texts are in English and French, and those of all components but the esco elements also in Spanish.
A component takes the language from `<html lang>`.

## Release

`npm run package` makes one npm package for each file in `build/packages`, with the version in
`package.json`. Each has the file under two names, `dist/<file>.js` and `dist/<file>.min.js`, because pages
written for the Vue 2 packages use either; the two are the same. It has the licenses of the libraries in
the file as well. The packages are published from there, all with one version;
the steps are in [RELEASE.md](../docs/en/developer/RELEASE.md).
