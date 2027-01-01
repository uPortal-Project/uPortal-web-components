# sidebar-nav

Topics with links, from a JSON file of the site. Each topic opens and closes by itself.

```html
<sidebar-nav link-data-url="/links.json"></sidebar-nav>
```

## Attributes

`link-data-url` (required) is the address of the file. It is also the property `linkDataUrl`.
`label` names the navigation for screen readers, in place of "Links", on a page with more than one.

```json
{
  "topics": [
    {
      "title": "Students",
      "links": [{ "title": "Grades", "url": "/uPortal/p/grades" }]
    }
  ]
}
```

It has no slots, events or CSS variables. Its texts are in English, French and Spanish.

## Requests

`GET link-data-url` with the cookie of the page's own origin, and without the user's ID token.

## States

| State                                 | What it shows                        |
| ------------------------------------- | ------------------------------------ |
| No answer yet                         | "Loading…"                           |
| No topics                             | "There are no links here."           |
| A failure, or a file that is not this | A message with a button to try again |
| No `link-data-url`                    | Nothing, and an error in the console |

## Keyboard

Tab goes through the topics and the links of the open ones. Enter or Space opens and closes a topic.

## Changes in version 2

- One file without Vue. It can be a module or a plain script.
- Each topic is a button that tells a screen reader whether it is open. The links of a closed topic are not
  in the way of the keyboard.
- An open topic is as tall as its links.
- It is a navigation landmark with the name "Links", or the one in the new attribute `label`.
- Messages for the states above.
- For users who want less motion the topics open at once.
- A `link-data-url` that a script changes is read again.
- Links are `http`, `https`, `mailto`, `tel` or relative addresses.
