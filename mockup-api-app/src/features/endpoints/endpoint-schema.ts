import { z } from "zod";

import {
  authDraftSchema,
  checkCustomAuth,
  savedAuthSchema,
} from "@/features/auth-scheme/auth-scheme";

import { HTTP_METHODS } from "./api";

/** Same limits as the server's EndpointRequest and its path template validator. */
export const ENDPOINT_NAME_MAX_LENGTH = 100;
export const PATH_MAX_LENGTH = 255;
export const DESCRIPTION_MAX_LENGTH = 1000;
const MAX_SEGMENTS = 20;
const LITERAL = /^[A-Za-z0-9._~-]+$/;
const PARAM = /^\{([A-Za-z][A-Za-z0-9_]*)\}$/;

/** "/pokemon/{id}": literal segments or named parameters, no trailing slash, no repeated names. */
export function isValidPathTemplate(value: string): boolean {
  if (!value.startsWith("/") || value.length < 2 || value.endsWith("/")) {
    return false;
  }
  const segments = value.slice(1).split("/");
  if (segments.length > MAX_SEGMENTS) {
    return false;
  }
  const names = new Set<string>();
  return segments.every((segment) => {
    const param = PARAM.exec(segment);
    if (param?.[1]) {
      if (names.has(param[1])) {
        return false;
      }
      names.add(param[1]);
      return true;
    }
    return LITERAL.test(segment);
  });
}

// Validation messages are translation keys; the form translates them when it shows the error.
export const newEndpointSchema = z
  .object({
    method: z.enum(HTTP_METHODS),
    pathTemplate: z
      .string()
      .trim()
      .min(1, "errors.required")
      .max(PATH_MAX_LENGTH, "errors.maxLength")
      .refine(isValidPathTemplate, "endpoints.create.invalidPath"),
    name: z
      .string()
      .trim()
      .min(1, "errors.required")
      .max(ENDPOINT_NAME_MAX_LENGTH, "errors.maxLength"),
    description: z.string().max(DESCRIPTION_MAX_LENGTH, "errors.maxLength"),
    authMode: z.enum(["INHERIT", "NONE", "CUSTOM"]),
    auth: authDraftSchema,
    /** Always null when creating: nothing is stored yet. */
    authSaved: savedAuthSchema,
    /** ISO date-time, or "" for no expiry. */
    expiresAt: z.string(),
    enabled: z.boolean(),
  })
  .superRefine(checkCustomAuth);

export type NewEndpointValues = z.infer<typeof newEndpointSchema>;
