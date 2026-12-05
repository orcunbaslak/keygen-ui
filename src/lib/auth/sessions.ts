import type { Token } from '@/lib/types/keygen'

/** The name every dashboard sign-in gives its Keygen token (see AuthProvider.login). */
export const SESSION_TOKEN_NAME = 'Keygen UI Session'

/** A token a dashboard sign-in created. */
export const isSessionToken = (token: Token) => token.attributes.name === SESSION_TOKEN_NAME

/**
 * Dashboard sign-in tokens other than the current one: other browsers, and
 * old sign-ins (tokens created before sign-in tokens expired never do).
 * With no known current id, returns none rather than risk signing this
 * browser out.
 */
export function otherSessionTokens(tokens: Token[], currentId: string | null | undefined): Token[] {
  if (!currentId) return []
  return tokens.filter((t) => isSessionToken(t) && t.id !== currentId)
}
