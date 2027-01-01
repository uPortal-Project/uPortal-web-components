import { isListedOrigin } from './token-origins';

/**
 * Whether a page may show content from an address: from its own origin, and from the https origins
 * that it names in `content-origins`, written as those of `token-origins`.
 */
export function mayShowContent(url: string, contentOrigins = ''): boolean {
  return isListedOrigin(url, contentOrigins, 'content-origins');
}
