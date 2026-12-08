import { useId } from "react";
import { useTranslation } from "react-i18next";

import { IconDelete, IconLink, IconWarning, NavStreams } from "@/components/icons";
import { ICONS, isIconKey } from "@/components/icons/catalog";
import { Button } from "@/components/ui/Button";
import { HelpHint } from "@/components/ui/HelpHint";
import { Input } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { IconPicker } from "@/features/projects/AppearancePickers";
import { SettingRow as Row, SettingsGroup } from "@/features/settings/SettingsSection";

import type { StreamDetail, StreamSchema } from "./api";
import { MAX_ENTITIES, settingsProblems, type SettingsProblem } from "./stream-settings";

const CHANNELS = ["SSE", "WEBSOCKET"] as const;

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
 * A stream's own settings: its name, icon and path, how it sends (channel and entities), and
 * deleting it. They are saved with the rest of the stream, from the header.
 */
export function SettingsTab({
  stream,
  schema,
  onChange,
  showErrors,
  pathTaken,
  onDelete,
}: {
  stream: StreamDetail;
  schema: StreamSchema;
  onChange: (schema: StreamSchema) => void;
  showErrors: boolean;
  /** The server answered that another stream already uses this path. */
  pathTaken: boolean;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const problems = settingsProblems(schema);
  const shown = (problem: SettingsProblem) =>
    (showErrors || problem !== "name") && problems.has(problem);
  const set = (patch: Partial<StreamSchema>) => onChange({ ...schema, ...patch });
  const iconKey = isIconKey(schema.icon) ? schema.icon : "chart";
  const GroupIcon = isIconKey(schema.icon) ? ICONS[schema.icon] : NavStreams;
  const fromResource = schema.source === "RESOURCE";

  return (
    <div className="flex flex-col gap-8">
      <SettingsGroup
        id="identity"
        icon={GroupIcon}
        title={t("streams.settings.identity")}
        description={t("streams.settings.identityDescription")}
      >
        <div className="flex flex-col gap-5">
          <Row label={t("streams.settings.name")} htmlFor={`${id}-name`}>
            <Input
              id={`${id}-name`}
              value={schema.name}
              maxLength={100}
              onChange={(event) => set({ name: event.target.value })}
              aria-invalid={shown("name")}
            />
            {shown("name") && <Problem>{t("errors.required")}</Problem>}
          </Row>
          <Row label={t("streams.settings.icon")}>
            <IconPicker value={iconKey} onChange={(icon) => set({ icon })} name={`${id}-icon`} />
          </Row>
          <Row
            label={t("streams.settings.path")}
            htmlFor={`${id}-path`}
            hint={
              <HelpHint label={t("streams.chaos.about", { name: t("streams.settings.path") })}>
                {t("streams.settings.pathHelp")}
              </HelpHint>
            }
          >
            <Input
              id={`${id}-path`}
              value={schema.path}
              spellCheck={false}
              autoComplete="off"
              maxLength={255}
              onChange={(event) => set({ path: event.target.value })}
              aria-invalid={shown("path") || pathTaken}
              className="font-mono"
            />
            {shown("path") ? (
              <Problem>{t("streams.create.invalidPath")}</Problem>
            ) : pathTaken ? (
              <Problem>{t("streams.create.pathTaken")}</Problem>
            ) : (
              schema.path !== stream.path && (
                <Warning>{t("streams.settings.pathChanged", { path: stream.path })}</Warning>
              )
            )}
          </Row>
        </div>
      </SettingsGroup>

      <SettingsGroup
        id="delivery"
        icon={IconLink}
        title={t("streams.settings.delivery")}
        description={t("streams.settings.deliveryDescription")}
      >
        <div className="flex flex-col gap-5">
          <Row
            label={t("streams.settings.channel")}
            hint={
              <HelpHint label={t("streams.chaos.about", { name: t("streams.settings.channel") })}>
                {t("streams.settings.channelHelp")}
              </HelpHint>
            }
          >
            <div className="flex">
              <SegmentedControl
                legend={t("streams.settings.channel")}
                name={`${id}-channel`}
                value={schema.channel}
                onChange={(channel) => set({ channel })}
                options={CHANNELS.map((option) => ({
                  value: option,
                  label: t(`streams.channel.${option}`),
                }))}
              />
            </div>
            {schema.channel !== stream.channel && (
              <Warning>{t("streams.settings.channelChanged")}</Warning>
            )}
          </Row>
          <Row
            label={t("streams.settings.entities")}
            htmlFor={`${id}-entities`}
            hint={
              <HelpHint label={t("streams.chaos.about", { name: t("streams.settings.entities") })}>
                {fromResource
                  ? t("streams.settings.entitiesFromResource")
                  : t("streams.settings.entitiesHelp")}
              </HelpHint>
            }
          >
            <fieldset disabled={fromResource} className={fromResource ? "opacity-50" : undefined}>
              <NumberInput
                id={`${id}-entities`}
                value={fromResource ? 1 : schema.entityCount}
                onChange={(entityCount) => set({ entityCount })}
                min={1}
                max={MAX_ENTITIES}
                invalid={shown("entities")}
              />
            </fieldset>
            {shown("entities") && (
              <Problem>{t("streams.create.between", { max: MAX_ENTITIES })}</Problem>
            )}
          </Row>
        </div>
      </SettingsGroup>

      <SettingsGroup
        id="danger"
        icon={IconWarning}
        title={t("streams.settings.danger")}
        description={t("streams.settings.dangerDescription")}
        tone="danger"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-medium">{t("streams.settings.delete")}</p>
            <p className="text-sm text-fg-muted">
              {t("streams.settings.deleteDescription", { count: stream.clients })}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={onDelete}
            className="shrink-0 gap-2 border-danger/40 text-danger hover:bg-danger/10"
          >
            <IconDelete className="size-4" aria-hidden />
            {t("streams.settings.delete")}
          </Button>
        </div>
      </SettingsGroup>
    </div>
  );
}
