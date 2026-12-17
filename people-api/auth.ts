/** Who is asking: what the access rules need to know, and nothing else. */
export interface Viewer {
  personId: string;
  companyId: string;
}

/**
 * Demo-only sign-in: a fixed token. A real API would verify a signed JWT or session cookie here
 * and read these two ids from it. Nothing else in the API would change.
 */
const DEMO_TOKENS: Record<string, Viewer> = {
  'jordan-token': { personId: 'p1', companyId: 'c1' },
};

/** Reads `Authorization: Bearer <token>`. No header or an unknown token means not signed in. */
export function viewerFromRequest(request: Request): Viewer | null {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  return token && Object.hasOwn(DEMO_TOKENS, token) ? DEMO_TOKENS[token] : null;
}
