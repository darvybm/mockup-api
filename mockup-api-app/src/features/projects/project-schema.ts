import { z } from "zod";

/** Same limits as the server's ProjectRequest. */
export const PROJECT_NAME_MAX_LENGTH = 100;
export const PROJECT_DESCRIPTION_MAX_LENGTH = 1000;

// Validation messages are translation keys; the form translates them when it shows the error.
export const projectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "errors.required")
    .max(PROJECT_NAME_MAX_LENGTH, "errors.maxLength"),
  description: z.string().trim().max(PROJECT_DESCRIPTION_MAX_LENGTH, "errors.maxLength"),
});

export type ProjectValues = z.infer<typeof projectSchema>;
