# The content renderers

One file, `content.js`, defines two elements that show content from elsewhere:

- `content-portlet-renderer` shows the markup of a portlet.
- `content-widget-renderer` fills a [Handlebars](https://handlebarsjs.com/) template with data.

[dashboard-carousel](dashboard-carousel.md) shows its portlets with them.

```html
<content-portlet-renderer
  portlet-html-url="/uPortal/api/v4-3/portlet/campus-news.html"
></content-portlet-renderer>
<content-widget-renderer
  template="<h2>{{config.title}}</h2><p>{{content.text}}</p>"
  config='{"title": "Today", "launchText": "Open", "links": [{"title": "Map", "href": "/map"}]}'
  url="/today.json"
></content-widget-renderer>
```

## Attributes

| Attribute          | Default | Meaning                                                                         |
| ------------------ | ------- | ------------------------------------------------------------------------------- |
| `portlet-html-url` | none    | Portlet renderer: the address of the markup                                     |
| `template`         | none    | Widget renderer: the Handlebars template                                        |
| `config`           | `{}`    | Widget renderer: the settings as JSON, or as an object in the property `config` |
| `type`             | none    | Widget renderer: a word for the template, `{{$root.tabContext}}`                |
| `url`              | none    | Widget renderer: the address of JSON for the template, `content`                |
| `content-origins`  | none    | Other origins that may give the content                                         |
| `form-origins`     | none    | Other origins that forms in the content may post to                             |
| `token-origins`    | none    | Other origins that may have the user's ID token                                 |
| `custom-elements`  | none    | Names of custom elements that stay in the markup, separated by spaces           |
| `raw-markup`       | `false` | Shows the markup as it is, without cleaning it                                  |
| `debug`            | `false` | Sends no ID token                                                               |

Each attribute is also a property in camel case. A boolean attribute is false only when it is absent
or `"false"`. They have no slots and dispatch no events.

CSS variables of a widget: `--widget-fg-color`, `--widget-title-fg-link-color` and
`--widget-title-fg-link-hover-color`.

## Requests

`GET /uPortal/api/v5-1/userinfo`, and then `GET` of the address with `Authorization: Bearer <token>` and the
cookie of the page's own origin.

The content comes from the page's own origin, and from the origins in `content-origins`. An address on any
other is not asked, and what it redirects to on another is not shown. The token goes to the page's own origin,
and to the origins in `token-origins`; a request to any other origin goes without it. These attributes and
`form-origins` list `https` origins separated by spaces, each written as `https://api.example.edu` or
`https://api.example.edu:8443`: without a path, a final slash or a wildcard. Any other entry has no effect,
and the console says so.

## What stays of the markup

Text, headings, lists, tables, links, images and forms stay, with classes, ids, roles, `aria-` and `data-`
attributes. The rest goes:

- Scripts and event handlers such as `onclick`, frames, drawings (`svg`), audio, video and column groups.
- Addresses that are not `http`, `https` or relative. Links can be `mailto` and `tel` too, and an image can be
  in its address (`data:image/`).
- Attributes that are none of the usual ones, such as `srcset`.
- In a `style` attribute, everything but text, colors, sizes, margins, padding and borders. Negative values and
  values with `calc()`, `min()`, `var()` or another function that is no color go too.
- Elements more than 100 levels deep move up to that level.

Markup of the page's own origin also keeps these, and markup of another origin does not:

- The `<form>` tag, when the form posts to the page's own origin or to one in `form-origins`. Without the tag the
  fields stay, and the console says why. The address of a single button (`formaction`) goes, so the form has the
  only one.
- Style sheets, in a `<style>` or by the address of a `<link>` to the page's own origin. They apply to the
  portlet alone. Imports, fonts, images of other origins, `position: fixed`, values with an escape or a
  comment, rules inside rules, and `@layer`, `@container` and `@scope` go. A rule for `:root`, `html` or
  `body` matches nothing, so a portlet that sets its variables there needs them on an element of its own.
  Rules with `:has()`, `&`, `::picker()` or `::backdrop`, and with a space or another combinator in `:is()`,
  `:where()` or `:not()`, go. So do columns, a `filter` with a variable or many functions, and a `grid-` value
  with a number above 999. Of a shorthand with a variable, a longhand after it for a part of it leaves only
  that part: `margin: var(--a) auto; margin-bottom: 0` becomes `margin-bottom: 0`. Put the longhand in a rule
  of its own. The first 50 sheets count, and one with more than 50 brackets in each other does not.
- Custom elements that the page names in `custom-elements`, such as `custom-elements="content-carousel"`.
  Their attributes stay, but for event handlers, addresses of scripts or of another origin, and the attributes
  `messages`, `token-origins`, `content-origins`, `form-origins`, `custom-elements` and `raw-markup`. Of any
  other element only the tag goes, and what is in it stays. The content renderers and the dashboards never
  stay. A portlet cannot define its element here, because its scripts do not run.

An element acts as the user and with what the portlet writes in its attributes. Only an attribute that is an
address is checked here, and not addresses in JSON or in a list: an element has to check these by itself. Name
only elements that you would let every author of a portlet use.

Whatever a portlet places where, it stays inside its box. The portlets of a page share about a second for
reading their markup, and one that takes longer shows a message. When others used the time, it tries once more
by itself. A portlet can have 50,000 elements and texts, and a `style` attribute 10,000 characters, and a
style sheet 500,000. A style sheet can still make a page slow.

`raw-markup` turns the cleaning off for a page that trusts the source. With it, `<script>` still does not run,
but event handlers do. The styles of the page do not reach the content, and its style sheets do not reach the
page.

## Templates

A template has the syntax of Handlebars 4.7, with its helpers `if`, `unless`, `each`, `with`, `lookup` and
`log`. It is read and not compiled, so the page's content security policy need not allow `unsafe-eval`. There
are no partials, decorators or helpers of the site.

The template gets `config`, `content` (the JSON of `url`, or an empty object) and `$root.tabContext` (the
`type`). It sees only what the data itself has, and nothing for a function. Each `{{{value}}}` is cleaned by
itself, unless `raw-markup` is set. It cannot open a tag that another part of the template closes, and style
sheets in it go. In an attribute it stays the text of that attribute, which needs quotes. In a tag it can add
`checked`, `selected`, `disabled`, `readonly`, `required`, `multiple`, `open`, `reversed`, `class`, `title`,
`role`, `lang`, `dir`, `tabindex`, `placeholder`, `aria-` and `data-` attributes, with values in double
quotes, and no other. In a form its own form tags go. A call of `log` counts as 500 parts, and cleaning a
value as 25.

A template can have 100,000 characters, make 300,000, repeat 5,000 times, fill 50,000 parts and go 50 levels
deep.

In a dashboard a layout or a layout document of another origin can have templates. These get no settings and
no data of the user from anywhere else: not from the page's own origin, and not from another one in
`token-origins`.

Below it are the links in `config.links`, each with `title`, `href` and `target`, and the text of
`config.launchText`.

## States

| State                                                 | What it shows                            |
| ----------------------------------------------------- | ---------------------------------------- |
| No answer yet                                         | "Loading…"                               |
| A failure, or an address that is not allowed          | A message with a button to try again     |
| A template that is not one, or that goes past a limit | A message, and the reason in the console |

## Changes in version 2

- One file without Vue. It can be a module or a plain script.
- The markup is cleaned. Among what goes are event handlers in attributes such as `onclick`, `javascript:` links,
  frames (`<iframe>`), custom elements that the page does not name, and the style rules that
  [the list above](#what-stays-of-the-markup) leaves out. `raw-markup="true"` on a renderer turns the cleaning off for
  that one.
- Content comes from the page's own origin. Another one gives it when `content-origins` names it, and gets the
  ID token when `token-origins` does.
- A form posts to the page's own origin, and to others that `form-origins` names. Of any other form the fields stay
  without the form.
- Templates have limits, and need no `unsafe-eval`. A tag that a `{{{value}}}` opens ends with the value.
- `config` can be JSON in the attribute, and needs no `links`.
- Links are `http`, `https`, `mailto`, `tel` or relative addresses.
- Messages for the states above, in English, French and Spanish.
