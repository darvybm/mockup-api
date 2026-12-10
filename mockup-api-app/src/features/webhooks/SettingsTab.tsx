import { useId } from "react";
import { useTranslation } from "react-i18next";

import { IconDelete, IconTerminal, IconWarning, NavWebhooks, TabSource } from "@/components/icons";
import { ICONS, isIconKey } from "@/components/icons/catalog";
import { Button } from "@/components/ui/Button";
import { HelpHint } from "@/components/ui/HelpHint";
import { Input } from "@/components/ui/Input";
import { IconPicker } from "@/features/projects/AppearancePickers";
import { SettingRow as Row, SettingsGroup } from "@/features/settings/SettingsSection";

import type { WebhookDetail, WebhookSchema } from "./api";
import { ControlApi } from "./ControlApi";
import { TriggerEditor } from "./TriggerEditor";
import { settingsProblems, type SettingsProblem } from "./webhook-format";

const Problem = ({ children }: { children: string }) => (
  <p className="mt-1.5 text-xs text-danger">{children}</p>
);

const Warning = ({ children }: { children: string }) => (
  <p className="mt-1.5 flex items-start gap-1.5 text-xs text-warning">
    <IconWarning className="mt-px size-3.5 shrink-0" aria-hidden />
    {children}
  </p>
);

/**
 * A webhook's own settings: its name, icon and address, when it is sent, the control endpoints
 * for tests, and deleting it. They are saved with the rest of the webhook, from the header.
 */
export function SettingsTab({
  webhook,
  schema,
  onChange,
  onTrigger,
  projectId,
  showErrors,
  onDelete,
}: {
  webhook: WebhookDetail;
  schema: WebhookSchema;
  onChange: (patch: Partial<Pick<WebhookSchema, "name" | "icon" | "url">>) => void;
  onTrigger: (trigger: WebhookSchema["trigger"]) => void;
  projectId: string;
  showErrors: boolean;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const problems = new Set(settingsProblems(schema));
  // The address is checked as it is written; the name only once saving was tried.
  const shown = (problem: SettingsProblem) =>
    (showErrors || (problem === "url" && schema.url.trim() !== "")) && problems.has(problem);
  const iconKey = isIconKey(schema.icon) ? schema.icon : "bell";
  const GroupIcon = isIconKey(schema.icon) ? ICONS[schema.icon] : NavWebhooks;
  const kindChanged = schema.trigger.kind !== webhook.trigger.kind;

  return (
    <div className="flex flex-col gap-8">
      <SettingsGroup
        id="identity"
        icon={GroupIcon}
        title={t("webhooks.settings.identity")}
        description={t("webhooks.settings.identityDescription")}
      >
        <div className="flex flex-col gap-5">
          <Row label={t("webhooks.settings.name")} htmlFor={`${id}-name`}>
            <Input
              id={`${id}-name`}
              value={schema.name}
              maxLength={100}
              onChange={(event) => onChange({ name: event.target.value })}
              aria-invalid={shown("name")}
            />
            {shown("name") && <Problem>{t("errors.required")}</Problem>}
          </Row>
          <Row label={t("webhooks.settings.icon")}>
            <IconPicker
              value={iconKey}
              onChange={(icon) => onChange({ icon })}
              name={`${id}-icon`}
            />
          </Row>
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <label htmlFor={`${id}-url`} className="text-sm font-medium text-fg">
                {t("webhooks.settings.url")}
              </label>
              <HelpHint label={t("streams.chaos.about", { name: t("webhooks.settings.url") })}>
                {t("webhooks.settings.urlHelp")}
              </HelpHint>
            </div>
            <div>
              <Input
                id={`${id}-url`}
                value={schema.url}
                spellCheck={false}
                autoComplete="off"
                inputMode="url"
                maxLength={2000}
                placeholder="http://localhost:3000/webhooks"
                onChange={(event) => onChange({ url: event.target.value })}
                aria-invalid={shown("url")}
                className="font-mono"
              />
              {shown("url") && <Problem>{t("webhooks.create.invalidUrl")}</Problem>}
            </div>
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup
        id="trigger"
        icon={TabSource}
        title={t("webhooks.settings.trigger")}
        description={t("webhooks.settings.triggerDescription")}
      >
        <TriggerEditor
          value={schema.trigger}
          onChange={onTrigger}
          projectId={projectId}
          showErrors={showErrors}
          name={`${id}-trigger`}
          hideLegend
        />
        {kindChanged && schema.content.variants.length > 0 && (
          <Warning>{t("webhooks.settings.triggerChanged")}</Warning>
        )}
      </SettingsGroup>

      <SettingsGroup
        id="testing"
        icon={IconTerminal}
        title={t("webhooks.settings.testing")}
        description={t("webhooks.settings.testingDescription")}
      >
        <ControlApi projectId={projectId} webhook={webhook} />
      </SettingsGroup>

      <SettingsGroup
        id="danger"
        icon={IconWarning}
        title={t("webhooks.settings.danger")}
        description={t("webhooks.settings.dangerDescription")}
        tone="danger"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-medium">{t("webhooks.settings.delete")}</p>
            <p className="text-sm text-fg-muted">{t("webhooks.settings.deleteDescription")}</p>
          </div>
          <Button
            variant="secondary"
            onClick={onDelete}
            className="shrink-0 gap-2 border-danger/40 text-danger hover:bg-danger/10"
          >
            <IconDelete className="size-4" aria-hidden />
            {t("webhooks.settings.delete")}
          </Button>
        </div>
      </SettingsGroup>
    </div>
  );
}
