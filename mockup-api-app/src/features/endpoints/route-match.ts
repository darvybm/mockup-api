/** The parameters of a path for a template such as /pokemon/{id}, or null when it does not fit. */
export function matchPath(template: string, path: string): Record<string, string> | null {
  const expected = template.split("/").filter(Boolean);
  const actual = path.split("/").filter(Boolean);
  if (expected.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (const [index, segment] of expected.entries()) {
    const value = actual[index] ?? "";
    const param = /^\{(.+)\}$/.exec(segment);
    if (param?.[1]) params[param[1]] = decodeURIComponent(value);
    else if (segment !== value) return null;
  }
  return params;
}

/** How specific a template is: literal segments count more than parameters, as on the server. */
const literalSegments = (template: string) =>
  template.split("/").filter((segment) => segment && !segment.startsWith("{")).length;

export type RouteMatch<T> =
  | { kind: "found"; endpoint: T; params: Record<string, string> }
  | { kind: "wrongMethod"; allow: string[] }
  | { kind: "none" };

/**
 * The endpoint that answers a request: among those whose template fits the path, the most
 * literal one with the same method. When only other methods fit, says which ones are allowed.
 */
export function findRoute<T extends { method: string; pathTemplate: string }>(
  endpoints: readonly T[],
  method: string,
  path: string,
): RouteMatch<T> {
  const fitting = endpoints
    .map((endpoint) => ({ endpoint, params: matchPath(endpoint.pathTemplate, path) }))
    .filter((candidate) => candidate.params !== null)
    .toSorted(
      (a, b) => literalSegments(b.endpoint.pathTemplate) - literalSegments(a.endpoint.pathTemplate),
    );
  const sameMethod = fitting.find(
    (candidate) => candidate.endpoint.method === method.toUpperCase(),
  );
  if (sameMethod?.params) {
    return { kind: "found", endpoint: sameMethod.endpoint, params: sameMethod.params };
  }
  if (fitting.length > 0) {
    return { kind: "wrongMethod", allow: [...new Set(fitting.map((c) => c.endpoint.method))] };
  }
  return { kind: "none" };
}
