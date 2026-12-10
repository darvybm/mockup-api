import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { ApiError } from "@/lib/api/api-error";

import { SLUG_PATTERN, slugify } from "./api";

const NAME_MAX = 80;
const SLUG_MAX = 40;

/** Name and header value, shared by the new and rename dialogs. */
/**
 * `suggested` marks the initial name as a suggestion: it still follows what is chosen, as if
 * nothing had been typed.
 */
export function useIdentity(initial: { name: string; slug: string }, suggested = false) {
  const { t } = useTranslation();
  const [name, setNameState] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  // Both follow what is chosen until they are edited by hand.
  const [nameEdited, setNameEdited] = useState(!suggested && initial.name !== "");
  const [slugEdited, setSlugEdited] = useState(!suggested && initial.slug !== "");
  const [touched, setTouched] = useState(false);
  const [taken, setTaken] = useState<string | null>(null);

  const setName = (value: string, byHand: boolean) => {
    if (!byHand && nameEdited) return;
    if (byHand) setNameEdited(true);
    setNameState(value);
    if (!slugEdited) setSlug(slugify(value));
  };

  const nameError = touched && name.trim() === "" ? t("scenarios.form.nameRequired") : undefined;
  const slugError = !touched
    ? undefined
    : slug === ""
      ? t("scenarios.form.slugRequired")
      : !SLUG_PATTERN.test(slug)
        ? t("scenarios.form.slugInvalid")
        : slug === taken
          ? t("scenarios.form.slugTaken")
          : undefined;

  return {
    name: name.trim(),
    slug,
    /** Fills the name from a choice, unless it was typed. */
    suggest: (value: string) => setName(value, false),
    valid: () => {
      setTouched(true);
      return name.trim() !== "" && SLUG_PATTERN.test(slug) && slug !== taken;
    },
    /** Shows the server's answer when the header value is in use; true when it was that. */
    onError: (error: unknown) => {
      const isTaken = error instanceof ApiError && error.status === 409;
      if (isTaken) {
        setTouched(true);
        setTaken(slug);
      }
      return isTaken;
    },
    fields: (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("scenarios.form.name")} error={nameError}>
          {(control) => (
            <Input
              {...control}
              value={name}
              maxLength={NAME_MAX}
              placeholder={t("scenarios.form.namePlaceholder")}
              onChange={(event) => setName(event.target.value, true)}
            />
          )}
        </Field>
        <Field label={t("scenarios.form.slug")} error={slugError}>
          {(control) => (
            <Input
              {...control}
              value={slug}
              maxLength={SLUG_MAX}
              spellCheck={false}
              autoComplete="off"
              placeholder="pago-rechazado"
              onChange={(event) => {
                setSlug(event.target.value.toLowerCase().replaceAll(" ", "-"));
                setSlugEdited(true);
              }}
              className="font-mono"
            />
          )}
        </Field>
      </div>
    ),
  };
}
