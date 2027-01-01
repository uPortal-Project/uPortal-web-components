# eyebrow-user-info

The user's name and picture in the page header. A click shows the email address and links to the account
and out of the portal. The page gives all of it as attributes; the component sends no requests.

```html
<eyebrow-user-info
  display-name="Sam Student"
  picture="/people/sam.png"
  email="sam@example.edu"
  more-link="/uPortal/p/account"
  logout-link="/uPortal/Logout"
></eyebrow-user-info>
```

It shares its behavior with [user-profile-menu](user-profile-menu.md), which takes the user from the
portal instead.

## Attributes

| Attribute      | Default | Meaning                                                                         |
| -------------- | ------- | ------------------------------------------------------------------------------- |
| `display-name` | none    | The user's name                                                                 |
| `picture`      | none    | The address of the user's picture. A person takes its place when it cannot load |
| `email`        | none    | The email address                                                               |
| `more-link`    | none    | Where the picture in the menu leads, such as the user's account                 |
| `logout-link`  | none    | The address of the link "Sign out", which is left out without it                |
| `menu-is-dark` | `true`  | White text for a dark page header; `"false"` for black text                     |
| `avatar-size`  | `28px`  | The width and height of the picture in the page header                          |

Each attribute is also a property in camel case. It has no slots, events or CSS variables. Its texts are in
English, French and Spanish.

## Keyboard

Enter or Space opens and closes the menu, and Tab goes through its links. Escape closes it and gives the
focus back to the button. It closes too when the focus or a click goes elsewhere.

## Changes in version 2

- One file without Vue. It can be a module or a plain script, and its icon needs no Font Awesome on the
  page.
- The name and picture are a button, which works with the keyboard.
- Escape closes the menu, and it stays inside a narrow window.
- For users who want less motion the menu does not fade in.
- Links are `http`, `https`, `mailto`, `tel` or relative addresses.
- The language is that of the page (`<html lang>`), and Spanish is new.
