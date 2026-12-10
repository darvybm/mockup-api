/** Same limits as the server. */
export const MAX_DEFAULT_DELAY_MS = 10_000;
export const MAX_ALLOWED_ORIGINS = 20;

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
