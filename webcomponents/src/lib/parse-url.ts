/** An address against a base, or undefined when it is not one. */
export function parseUrl(value: string, base?: string | URL): URL | undefined {
  // URL.canParse and URL.parse are newer than the oldest browsers in README.md
  try {
    return new URL(value, base);
  } catch {
    return undefined;
  }
}
