/**
 * The text of a description that may hold HTML, as feeds and portlet definitions do: the markup is
 * dropped, entities are read and blocks are kept apart. The parsed document is never shown.
 */
export function plainText(value: string): string {
  const separated = value.replaceAll(/<(?=\/?(?:p|div|br|li|tr|h[1-6])\b)/gi, ' <');
  const { body } = new DOMParser().parseFromString(separated, 'text/html');
  for (const element of body.querySelectorAll('script, style')) {
    element.remove();
  }
  return body.textContent.replaceAll(/\s+/g, ' ').trim();
}
