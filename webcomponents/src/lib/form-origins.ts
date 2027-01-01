import { isListedOrigin } from './token-origins';

/**
 * Whether a form in markup may post to an address: of the page's own origin, and of the https origins
 * that the page names in `form-origins`, written as those of `token-origins`.
 */
export function mayPostForm(url: string, formOrigins = ''): boolean {
  return isListedOrigin(url, formOrigins, 'form-origins');
}
