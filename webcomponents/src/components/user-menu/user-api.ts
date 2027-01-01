import { textIn } from '../../lib/guards';
import { fetchToken, readClaims } from '../../lib/portal-api';

export interface User {
  readonly name: string | undefined;
  readonly initials: string;
  readonly picture: string | undefined;
}

/** The user of the ID token. Only the token itself is asked for, and it goes nowhere. */
export async function loadUser({ userInfoUrl }: { readonly userInfoUrl: string }): Promise<User> {
  const claims = readClaims(await fetchToken(userInfoUrl));
  const initials = [claims['given_name'], claims['family_name']].map(
    // A whole character: without `u` it could be half of one
    (name) => /\S/u.exec(textIn(name) ?? '')?.[0] ?? '',
  );
  return {
    name: textIn(claims['name']),
    initials: initials.join(''),
    picture: textIn(claims['image']) ?? textIn(claims['picture']),
  };
}
