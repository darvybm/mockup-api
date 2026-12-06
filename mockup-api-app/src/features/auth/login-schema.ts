import { z } from "zod";

/** Same limits as the server's LoginRequest, so most mistakes are caught before sending. */
export const USERNAME_MAX_LENGTH = 50;
export const PASSWORD_MAX_LENGTH = 72;

// Validation messages are translation keys; the form translates them when it shows the error.
const VALIDATION_KEYS = ["errors.required", "errors.maxLength"] as const;
type ValidationKey = (typeof VALIDATION_KEYS)[number];

export function isValidationKey(message: string): message is ValidationKey {
  return (VALIDATION_KEYS as readonly string[]).includes(message);
}

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, "errors.required" satisfies ValidationKey)
    .max(USERNAME_MAX_LENGTH, "errors.maxLength" satisfies ValidationKey),
  password: z
    .string()
    .min(1, "errors.required" satisfies ValidationKey)
    .max(PASSWORD_MAX_LENGTH, "errors.maxLength" satisfies ValidationKey),
});

export type LoginValues = z.infer<typeof loginSchema>;
