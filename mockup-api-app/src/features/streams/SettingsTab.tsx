import { useId } from "react";
import { useTranslation } from "react-i18next";

import {
  IconDelete,
  IconLink,
  IconRefresh,
  IconTerminal,
  IconWarning,
  NavStreams,
} from "@/components/icons";
import { ICONS, isIconKey } from "@/components/icons/catalog";
import { Button } from "@/components/ui/Button";
import { HelpHint } from "@/components/ui/HelpHint";
import { Input } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/Switch";
import { IconPicker } from "@/features/projects/AppearancePickers";
import { SettingRow as Row, SettingsGroup } from "@/features/settings/SettingsSection";

import type { StreamDetail, StreamSchema } from "./api";
import { SEED_MAX, settingsProblems, type SettingsProblem } from "./stream-settings";

const CHANNELS = ["SSE", "WEBSOCKET"] as const;

/** A new seed, easy to read and to copy into a test. */
const newSeed = () => Math.floor(Math.random() * 900_000) + 100_000;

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
 * A stream's own settings: its name, icon and path, how it sends (its channel), whether its
 * data repeats for tests, and deleting it. They are saved with the rest of the stream, from the header.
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
        </div>
      </SettingsGroup>

      <SettingsGroup
        id="testing"
        icon={IconTerminal}
        title={t("streams.settings.testing")}
        description={t("streams.settings.testingDescription")}
      >
        <div className="flex flex-col gap-5">
          <Row
            label={t("streams.settings.repeat")}
            htmlFor={`${id}-repeat`}
            hint={
              <HelpHint label={t("streams.chaos.about", { name: t("streams.settings.repeat") })}>
                {t("streams.settings.repeatHelp")}
              </HelpHint>
            }
          >
            <Switch
              id={`${id}-repeat`}
              checked={schema.seed !== null}
              onCheckedChange={(on) => set({ seed: on ? (stream.seed ?? newSeed()) : null })}
            />
          </Row>
          {schema.seed !== null && (
            <Row label={t("streams.settings.seed")} htmlFor={`${id}-seed`}>
              <div className="flex items-center gap-2">
                <div className="w-44 font-mono">
                  <NumberInput
                    id={`${id}-seed`}
                    value={schema.seed}
                    onChange={(seed) => set({ seed })}
                    min={0}
                    max={SEED_MAX}
                    invalid={shown("seed")}
                  />
                </div>
                <Button variant="ghost" onClick={() => set({ seed: newSeed() })} className="gap-2">
                  <IconRefresh className="size-4" aria-hidden />
                  {t("streams.settings.seedAnother")}
                </Button>
              </div>
              {shown("seed") && <Problem>{t("streams.settings.seedInvalid")}</Problem>}
            </Row>
          )}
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
