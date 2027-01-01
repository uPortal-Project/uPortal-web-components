const sheets = new Map<string, CSSStyleSheet>();

/**
 * Adds rules to the document or shadow root that an element is in, once. A shadow root can style the
 * elements a page puts into its slots, but not what is inside them.
 */
export function addPageStyles(element: Element, rules: string): void {
  const root = element.getRootNode();
  if (!(root instanceof Document || root instanceof ShadowRoot)) {
    return;
  }
  let sheet = sheets.get(rules);
  if (sheet === undefined) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(rules);
    sheets.set(rules, sheet);
  }
  if (!root.adoptedStyleSheets.includes(sheet)) {
    root.adoptedStyleSheets.push(sheet);
  }
}
