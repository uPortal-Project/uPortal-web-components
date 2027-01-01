# The dashboards

One file, `dashboard.js`, defines two elements that show the portlets in a region of the user's layout:

- `dashboard-carousel` has a slide for each folder (tab) of the region, and a button for each slide.
- `dashboard-content-grid` shows the portlets of all folders as cards in rows.

```html
<dashboard-carousel region-name="dashboard"></dashboard-carousel>
```

## Attributes

| Attribute             | Default                             | Meaning                                                       |
| --------------------- | ----------------------------------- | ------------------------------------------------------------- |
| `layout-api-url`      | `/uPortal/api/v4-3/dlm/layout.json` | The user's layout                                             |
| `region-name`         | `dashboard`                         | The name of the region                                        |
| `use-layout-doc-data` | `false`                             | Reads more about the portlets, such as their widgets          |
| `layout-doc-url`      | `/uPortal/api/layoutDoc`            | Where that is, when `use-layout-doc-data` is set              |
| `slick-options`       | `{}`                                | Carousel: settings as JSON, or as an object in `slickOptions` |
| `content-origins`     | none                                | Other origins that may give the content of portlets           |
| `form-origins`        | none                                | Other origins that forms in portlets may post to              |
| `token-origins`       | none                                | Other origins that may have the user's ID token               |
| `custom-elements`     | none                                | Names of custom elements that stay in the markup of portlets  |
| `raw-markup`          | `false`                             | Shows the markup of portlets as it is, without cleaning it    |
| `debug`               | `false`                             | Sends no ID token                                             |

Each attribute is also a property in camel case. The settings of `slick-options` are those of
[content-carousel](content-carousel.md#slick-options). With `dots` there are no buttons with names.

Slot: `empty`, for a region without folders (default: "no results found"). They dispatch no events.

### CSS variables

Carousel, starting with `--dash-carousel-`: `slick-item-height`, `item-border`, `item-border-radius` and
`maint-fg-color`, and for the buttons `btn-fg-color`, `btn-bg-color`, `btn-fg-active-color`,
`btn-bg-active-color`, `btn-fg-hover-color`, `btn-bg-hover-color`, `btn-padding` and `btn-font-size`.

Grid, starting with `--dcg-`: `container-flex`, `container-flex-flow`, `container-justify`, `card-flex`,
`card-spacing`, `card-bg-color`, `card-border`, `card-border-radius` and `card-body-padding`.

## Requests

- `GET layout-api-url`, and `GET layout-doc-url` with `use-layout-doc-data`. The second answers
  `{"layout": [...]}`, with objects that have the `fname` of a portlet and what to add to it.
- For each portlet `GET url`, its address in the layout. A portlet with a `widgetTemplate` is a widget instead,
  with `widgetConfig`, `widgetType` and the JSON of `widgetURL` or `widgetUrl`.

[The content renderers](content-renderer.md) load and show the portlets. That page has the rules for origins,
the ID token and the markup, which `token-origins`, `content-origins`, `form-origins`, `custom-elements` and
`raw-markup` pass on. They hold for the layout and the layout documents too, because these can have templates.

A portlet with the `lifecycleState` `MAINTENANCE` is not asked for. It says "Out of Service", with the
publishing parameter `customMaintenanceMessage`.

## States

| State                             | What it shows                               |
| --------------------------------- | ------------------------------------------- |
| The portal has not answered       | "Loading…"                                  |
| A region without folders, or none | The slot `empty`                            |
| Nobody is signed in               | "Sign in to see this content.", and a retry |
| Another failure                   | A message with a button to try again        |
| A failure of the layout documents | The portlets without them                   |

## Changes in version 2

- One file without Vue or jQuery. It can be a module or a plain script.
- The slides are those of [content-carousel](content-carousel.md): each is there once for a screen reader, and
  a mouse, a finger and the arrow keys move them. Tab goes on to the links of the next slide, which comes
  into view.
- The markup of portlets is cleaned. Among what goes are event handlers in attributes such as `onclick`,
  `javascript:` links, frames (`<iframe>`), custom elements that the page does not name, and
  [some style rules](content-renderer.md#what-stays-of-the-markup). `raw-markup="true"` on a dashboard turns the
  cleaning off for the portlets in it.
- Portlets and widgets come from the page's own origin. Another one gives them when `content-origins` names it,
  and gets the ID token when `token-origins` does.
- A form posts to the page's own origin, and to others that `form-origins` names. Of any other form the fields stay
  without the form.
- The grid shows a portlet in maintenance as the carousel does.
- Both read the address of a widget's data from `widgetURL` and `widgetUrl`.
- The blue of the buttons is darker, so that white text can be read on it.
- The names of the folders are plain text.
- Messages for the states above, in English, French and Spanish.
