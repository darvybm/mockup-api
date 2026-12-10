import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconShield } from "@/components/icons";
import { toast } from "@/components/ui/toast";
import {
  AUTH_TYPES,
  authDraftOf,
  authErrors,
  configuredFor,
  toAuthRequest,
  type AuthDraft,
} from "@/features/auth-scheme/auth-scheme";
import { AuthSchemeFields } from "@/features/auth-scheme/AuthSchemeFields";
import { useUpdateProjectAuth, type Project } from "@/features/projects/api";

import { SettingsSection } from "./SettingsSection";

/**
 * What the mock asks its callers for. Secrets are write-only: the server only says whether each
 * one is set, so an empty secret field keeps the stored value.
 */
export function AuthSection({ project }: { project: Project }) {
  const { t } = useTranslation();
  const save = useUpdateProjectAuth(project.id);
  const saved = project.auth;
  const [draft, setDraft] = useState(() => authDraftOf(saved));
  const [showErrors, setShowErrors] = useState(false);

  const configured = configuredFor(saved, draft.type);
  const initial = authDraftOf(saved);
  // The keys of the draft itself.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const dirty = (Object.keys(initial) as (keyof AuthDraft)[]).some(
    (key) => draft[key] !== initial[key],
  );
  const errors = authErrors(draft, configured);

  const onSave = () => {
    if (Object.keys(errors).length > 0) {
      setShowErrors(true);
      return;
    }
    save.mutate(toAuthRequest(draft), {
      onSuccess: (updated) => {
        setDraft(authDraftOf(updated.auth));
        setShowErrors(false);
        toast.success(t("settings.auth.saved"));
      },
    });
  };

  return (
    <SettingsSection
      id="auth"
      icon={IconShield}
      title={t("settings.sections.auth")}
      help={t("settings.auth.help")}
      dirty={dirty}
      saving={save.isPending}
      onSave={onSave}
      onDiscard={() => {
        setDraft(authDraftOf(saved));
        setShowErrors(false);
      }}
    >
      <AuthSchemeFields
        name="project-auth"
        draft={draft}
        onChange={(patch) => {
          setDraft((current) => ({ ...current, ...patch }));
          if (patch.type) setShowErrors(false);
        }}
        types={AUTH_TYPES}
        configured={configured}
        errors={showErrors ? errors : {}}
      />
    </SettingsSection>
  );
}
