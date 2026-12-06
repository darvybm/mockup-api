export const LOGIN_PATH = "/login";
export const HOME_PATH = "/app";

const NEXT_PARAM = "next";

/** Sign-in URL that brings the user back to `path` afterwards. */
export function loginPathFor(path: string): string {
  return `${LOGIN_PATH}?${new URLSearchParams({ [NEXT_PARAM]: path }).toString()}`;
}

/**
 * Where to go after signing in. Only same-site paths inside the console are accepted, so a crafted
 * link such as `/login?next=https://evil.example` cannot send the user to another site.
 */
export function redirectTarget(searchParams: URLSearchParams): string {
  const next = searchParams.get(NEXT_PARAM);
  if (next === null || !next.startsWith(HOME_PATH)) {
    return HOME_PATH;
  }
  const url = new URL(next, globalThis.location.origin);
  if (url.origin !== globalThis.location.origin) {
    return HOME_PATH;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}
