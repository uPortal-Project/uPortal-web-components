# user-profile-menu

A button with the user's picture and name, which opens a menu of the page's own links.

```html
<user-profile-menu>
  <div slot="header">User Profile</div>
  <div class="list-group">
    <a href="/uPortal/p/account" class="list-group-item list-group-item-action">Manage Account</a>
  </div>
  <a slot="footer" href="/uPortal/Logout">Sign Out</a>
</user-profile-menu>
```

## Attributes

| Attribute      | Default                      | Meaning                                             |
| -------------- | ---------------------------- | --------------------------------------------------- |
| `oidc-url`     | `/uPortal/api/v5-1/userinfo` | Where the user's ID token comes from                |
| `use-initials` | `false`                      | Shows the initials also when the user has a picture |
| `use-name`     | `true`                       | `false` leaves the name to screen readers alone     |

Each attribute is also a property in camel case. A boolean attribute is false only when it is absent
or `"false"`.

Slots: `header` above the menu, the links themselves without a slot name, and `footer` below. The
classes `list-group`, `list-group-item`, `list-group-item-action` and `d-flex` have a style of their own
in the menu, so the page needs no Bootstrap for them.

It dispatches no events.

### CSS variables

They start with `--user-profile-`:

- Button: `fg-color`, `trigger-padding`, `trigger-bg-color` and `trigger-bg-color-active`.
- Picture: `avatar-size`, and for the initials `fallback-bg-color` and `fallback-fg-color`.
- Menu: `dropdown-top-position`, `dropdown-right-position`, `dropdown-z-position`, `dropdown-margin`,
  `dropdown-font-size`, `dropdown-background`, `dropdown-border`, `dropdown-width` and
  `dropdown-shadow`.
- Header and footer: `header-bg-color` and `header-fg-color`.
- Links: `menu-fg-color`, and for list items `dropdown-item-bg-color`, `dropdown-item-fg-color`,
  `dropdown-item-bg-color-hover` and `dropdown-item-fg-color-hover`.

`dropdown-right-position` counts from the left in a right-to-left page.

## Requests

`GET oidc-url` with the portal's cookie, once. The ID token is read in the browser and goes nowhere
else. The name is its claim `name`, the initials come from `given_name` and `family_name`, and the
picture is `image`, else `picture`.

## States

| State                                    | What it shows                                       |
| ---------------------------------------- | --------------------------------------------------- |
| No answer yet, no user, or a failure     | A person, with the name "User menu". The menu works |
| No picture, or one that cannot be loaded | The initials, else a person                         |

## Keyboard

Enter or Space opens and closes the menu, and Tab goes through its links. Escape closes it and gives the
focus back to the button. It closes too when the focus or a click goes elsewhere.

## Changes in version 2

- One file without Vue. It can be a module or a plain script.
- The picture can also be the claim `picture`, and the initials take its place when it cannot be loaded.
- The menu works for a guest, and while the portal has not answered.
- Bootstrap is no longer part of it. The four classes above have a style; a page that uses others, such as
  `btn`, loads Bootstrap itself.
- Slotted content is the page's own, so the page's styles and scripts apply to it. An icon font of the page
  works in it without a `<link>` of its own. The links keep the menu's color, whatever a page header says
  of its links, except those with the class `btn`.
- The bars of the header and footer are there when the page fills their slots.
- Escape closes the menu, and it stays inside a narrow window.
- Text follows `--up-rem-scale`, which uPortal 6's skin sets.
