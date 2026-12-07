/** Same limits as the server. */
export const MIN_JWT_SECRET_BYTES = 32;
export const MAX_DEFAULT_DELAY_MS = 10_000;
export const MAX_ALLOWED_ORIGINS = 20;

/** A random URL-safe secret, for API keys and JWT secrets. */
export function randomSecret(bytes: number): string {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...values))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** Length of a text in UTF-8 bytes, as the server measures secrets. */
export const byteLength = (text: string) => new TextEncoder().encode(text).length;

/**
 * Turns what the user typed into an origin (scheme, host and port), or null when it is not one.
 * "*" stands for any origin.
 */
export function normalizeOrigin(text: string): string | null {
  const value = text.trim();
  if (value === "*") return value;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}
