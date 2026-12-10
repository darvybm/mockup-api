import { newResponse, newUid, type ResponseFormValues, type RuleFormValues } from "./endpoint-form";

/** Ready-made conditional responses for the most common error cases, with a starter rule. */
export const RESPONSE_TEMPLATES = [
  "blank",
  "notFound",
  "unauthorized",
  "forbidden",
  "validation",
  "rateLimited",
  "serverError",
] as const;

export type ResponseTemplate = (typeof RESPONSE_TEMPLATES)[number];

export const TEMPLATE_STATUS: Record<ResponseTemplate, number> = {
  blank: 200,
  notFound: 404,
  unauthorized: 401,
  forbidden: 403,
  validation: 422,
  rateLimited: 429,
  serverError: 500,
};

const json = (value: unknown) => JSON.stringify(value, null, 2);
const rule = (values: RuleFormValues): RuleFormValues[] => [values];

/**
 * A new conditional response from a template. The 404 rule points at the endpoint's first path
 * parameter when there is one, so it works right away.
 */
export function responseFromTemplate(
  template: ResponseTemplate,
  name: string,
  params: string[],
): ResponseFormValues {
  const statusCode = TEMPLATE_STATUS[template];
  const base = { ...newResponse(false, statusCode), uid: newUid(), name };

  switch (template) {
    case "notFound":
      return {
        ...base,
        body: json({ error: "not_found", message: "El recurso no existe" }),
        rules: rule(
          params[0]
            ? { source: "PATH_PARAM", key: params[0], operator: "EQUALS", value: "999" }
            : { source: "QUERY", key: "id", operator: "EQUALS", value: "999" },
        ),
      };
    case "unauthorized":
      return {
        ...base,
        body: json({ error: "unauthorized", message: "Falta el token de acceso" }),
        headers: [{ name: "WWW-Authenticate", value: "Bearer" }],
        rules: rule({ source: "HEADER", key: "Authorization", operator: "NOT_EXISTS", value: "" }),
      };
    case "forbidden":
      return {
        ...base,
        body: json({ error: "forbidden", message: "No tienes permiso para este recurso" }),
        rules: rule({ source: "HEADER", key: "X-Role", operator: "EQUALS", value: "guest" }),
      };
    case "validation":
      return {
        ...base,
        body: json({
          error: "validation_failed",
          fields: [{ field: "name", message: "Es obligatorio" }],
        }),
        rules: rule({ source: "BODY", key: "$.name", operator: "NOT_EXISTS", value: "" }),
      };
    case "rateLimited":
      return {
        ...base,
        body: json({ error: "too_many_requests", message: "Inténtalo de nuevo en un minuto" }),
        headers: [
          { name: "Retry-After", value: "60" },
          { name: "X-RateLimit-Remaining", value: "0" },
        ],
        rules: rule({
          source: "HEADER",
          key: "X-Simulate",
          operator: "EQUALS",
          value: "rate-limit",
        }),
      };
    case "serverError":
      return {
        ...base,
        body: json({ error: "internal_error", message: "Algo salió mal" }),
        rules: rule({ source: "HEADER", key: "X-Simulate", operator: "EQUALS", value: "error" }),
      };
    default:
      return base;
  }
}

/** A copy of a response, always conditional, placed right after the original. */
export function duplicateResponse(response: ResponseFormValues, name: string): ResponseFormValues {
  return {
    ...structuredClone(response),
    uid: newUid(),
    name,
    defaultResponse: false,
  };
}
