/** A template variable such as {{request.path.id}}. */
export const VARIABLE = /\{\{[^{}\n]+\}\}/g;

export const hasVariable = (text: string) => new RegExp(VARIABLE.source).test(text);

/**
 * The text with each template variable swapped for a number of the same length, so a template
 * can be checked as JSON and its errors still point at the right place.
 */
export function withoutVariables(text: string): string {
  return text.replaceAll(VARIABLE, (match) => "0".padEnd(match.length, " "));
}
