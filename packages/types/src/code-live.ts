// ============================================================
//  The session of a local server
// ============================================================

/**
 * The subprotocol a WebSocket of the local server speaks. The client offers it together
 * with the token subprotocol, and the server answers with this one.
 */
export const LOCAL_WS_PROTOCOL = 'flowcode.v1';

/**
 * A browser cannot set headers on a WebSocket, so the session token travels as a
 * subprotocol the client offers: this prefix followed by the token.
 */
export const SESSION_TOKEN_PROTOCOL_PREFIX = 'flowcode.token.';

/**
 * The link the local server prints carries the session token in the URL fragment, under
 * this name: `http://localhost:5173/#token=<token>`. A fragment is not sent to any server.
 */
export const SESSION_TOKEN_HASH_KEY = 'token';

/**
 * The subprotocols a WebSocket to the local server offers.
 * @param token - The session token.
 */
export function sessionProtocols(token: string): string[] {
  return [LOCAL_WS_PROTOCOL, `${SESSION_TOKEN_PROTOCOL_PREFIX}${token}`];
}
