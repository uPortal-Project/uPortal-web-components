# content-carousel

Slides from the portlet registry, an RSS feed, or elements of the page. uPortal-start's
`favorites-carousel` portlet shows the user's favorites with it.

## Attributes

| Attribute          | Default                            | Meaning                                                                   |
| ------------------ | ---------------------------------- | ------------------------------------------------------------------------- |
| `type`             | required                           | `portlet`, `rss`, `authenticated-rss` or `passthrough`, in any case       |
| `source`           | required, except for `passthrough` | The address of the registry or feed                                       |
| `token-origins`    | none                               | Other origins that may have the user's ID token                           |
| `slick-options`    | `{}`                               | Settings as JSON, or as an object in the property `slickOptions`          |
| `carousel-height`  | `auto`                             | The CSS height of the slides                                              |
| `fit-to-container` | `false`                            | Lets the slides fill the width, with the arrows over them                 |
| `text-align`       | `left`                             | The caption of a hero slide                                               |
| `heading`          | none                               | A heading above the slides, for a page that cannot fill the slot `header` |
| `heading-level`    | `3`                                | The level of `heading`                                                    |
| `empty-text`       | none                               | The text without slides, for a page that cannot fill the slot `empty`     |

The portal's Web Component portlets place the element without content. The attributes `heading` and
`empty-text` are for them; a slot that the page fills comes before its attribute.

Slots: `header` above the slides, and `empty` in place of them when there are none (default: "no
results found"). `type="passthrough"` shows the element's children, one slide each. A child with the
classes `slick-item`, `has-image`, `has-title` and `has-description`, and with `slick-image`,
`slick-title` and `slick-item-description` inside, looks like the other types' cards.

It dispatches `slide-change` when another slide is at the start, with its number in `detail`, counted from 0.
The method `goTo(number)` moves to a slide.

### slick-options

The names and defaults are those of [slick](https://kenwheeler.github.io/slick/#settings):
`slidesToShow` (1), `slidesToScroll` (1), `infinite` (true), `arrows` (true), `dots` (false),
`autoplay` (false), `autoplaySpeed` (3000), `initialSlide` (0), `variableWidth` (false),
`draggable` (true, for a mouse), `swipe` (true, for a finger) and `responsive`, whose breakpoints compare with the width of the window. Other settings have no effect,
among them `fade`, `vertical`, `centerMode`, `speed`, `rtl` and custom arrows.

With `slidesToShow` 1, each slide is a hero: one large image with a caption.

### CSS variables

`--cc-hero-text-display`, `--cc-slick-slide-width`, `--cc-slick-item-height`,
`--cc-slick-arrow-` with `position`, `size`, `content-left`, `content-right`, `background`,
`border-radius`, `border`, `box-shadow`, `padding`, `fg-color`, `opacity` and `font-family`,
`--cc-description-` with `order`, `flex`, `display`, `bgcolor`, `textcolor`, `margin`, `padding`,
`border-top` and `border-bottom`, `--cc-image-` with `order`, `flex`, `display`, `height`,
`min-height`, `max-height`, `bgcolor`, `margin` and `padding`, and `--cc-title-` with `order`,
`flex`, `display`, `bgcolor`, `fg-color`, `fg-link-color`, `fg-link-hover-color`, `margin`, `padding`, `overflow`,
`text-overflow`, `white-space`, `border-top` and `border-bottom`.

## Requests

- `portlet`: `GET /uPortal/api/v5-1/userinfo` with the session cookie, then `GET source` with
  `Authorization: Bearer <token>` and the cookie. A slide links to the portlet's
  `alternativeMaximizedLink`, else to `/uPortal/p/` and its fname. Its picture is `iconUrl`.
- `rss`: `GET source`, without a token.
- `authenticated-rss`: `GET source` with the token.

The token goes to the page's own origin and to the origins in `token-origins`. A request to any other
origin goes without it. `token-origins` lists `https` origins separated by spaces, each written as
`https://api.example.edu` or `https://api.example.edu:8443`: without a path, a final slash or a wildcard.
Any other entry has no effect, and the console says so.

The pictures in a feed of another site come from there or from a third one.

The picture of a feed's item is its `media:content`, else its first enclosure of an image type.
Every link opens a new tab. A card shows the description only when it has no picture.

## Keyboard

Tab goes to the previous button, the row of slides, the links in it, the next button, the button to pause and the dots. A
slide that gets the focus moves into view. Left and Right move the slides while the focus is on the row
or on a link of a card, and the focus goes along. They do nothing in the page's own slides, whose
fields need them. Buttons at an end that do nothing have `aria-disabled`.

## What it shows without slides

| State                                                | What it shows                                  |
| ---------------------------------------------------- | ---------------------------------------------- |
| The source has not answered                          | "Loading…"                                     |
| No items                                             | The `empty` slot, else `empty-text`            |
| The source fails, or a request takes over 30 seconds | A message and "Try again"                      |
| Nobody is signed in (401)                            | "Sign in to see this content." and "Try again" |

## Changes in version 2

- One file without Vue or jQuery. It can be a module or a plain script, and needs no style sheet. The
  package still has an empty `dist/slick-theme.css` for the pages that load it.
- The slides are a row that the browser scrolls. An infinite carousel goes around in both directions, with
  each slide there once for a screen reader. A mouse can drag the row and a finger can swipe it.
- Fixed: `slidesToScroll` sets how many slides the arrows and dots move by.
- New: the event `slide-change` and the method `goTo`.
- `slick-options` can be left out. The default is one slide at a time.
- Without `responsive` options, it shows fewer slides than `slidesToShow` where one would be narrower
  than about 100 pixels, as on a phone.
- Slides that move by themselves have a button to pause them, and wait while the pointer or the focus is
  on them. For users who want less motion they do not move by themselves, and nothing slides.
- The arrows are white on a dark circle, inside the carousel's box, and the dots are below the slides in
  the flow of the page. The `--cc-slick-arrow-` variables work with and without `fit-to-container`. With
  `--cc-slick-arrow-fg-color` there is no circle, unless the site sets `--cc-slick-arrow-background`.
- The user's ID token goes to the page's own origin. Another one gets it when `token-origins` names it.
- Descriptions are plain text. Links are `http`, `https`, `mailto`, `tel` or relative addresses.
- `header`, `empty` and the slides of `passthrough` are the page's own elements, so the page's styles and
  scripts work on them.
- Slides cannot be drawn with a Vue template (the scoped slot `slide`).
