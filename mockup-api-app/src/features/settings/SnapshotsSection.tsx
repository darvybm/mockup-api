import { useState } from "react";
import { useTranslation } from "react-i18next";

import { NavSnapshots } from "@/components/icons";
import { HelpHint } from "@/components/ui/HelpHint";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { useUpdateProjectSettings, type Project } from "@/features/projects/api";
import { cn } from "@/lib/cn";

import { SettingRow, SettingsSection } from "./SettingsSection";

const KEEP_OPTIONS = [1, 3, 5, 10] as const;

/** Whether a snapshot is taken before big changes to the records, and how many are kept. */
export function SnapshotsSection({ project }: { project: Project }) {
  const { t } = useTranslation();
  const save = useUpdateProjectSettings(project.id);
  const saved = project.settings;
  const [auto, setAuto] = useState(saved.autoSnapshots);
  const [keep, setKeep] = useState(saved.autoSnapshotsKeep);
  const dirty = auto !== saved.autoSnapshots || keep !== saved.autoSnapshotsKeep;
  const reset = (settings: Project["settings"]) => {
    setAuto(settings.autoSnapshots);
    setKeep(settings.autoSnapshotsKeep);
  };
  // A value saved outside the list still shows.
  const options = [...new Set<number>([...KEEP_OPTIONS, saved.autoSnapshotsKeep])].toSorted(
    (a, b) => a - b,
  );

  return (
    <SettingsSection
      id="snapshots"
      icon={NavSnapshots}
      title={t("settings.sections.snapshots")}
      help={t("settings.snapshots.help")}
      dirty={dirty}
      saving={save.isPending}
      onSave={() =>
        save.mutate(
          { ...saved, autoSnapshots: auto, autoSnapshotsKeep: keep },
          {
            onSuccess: (updated) => {
              reset(updated.settings);
              toast.success(t("settings.snapshots.saved"));
            },
          },
        )
      }
      onDiscard={() => reset(saved)}
    >
      <div className="flex flex-col gap-5">
        <SettingRow
          label={t("settings.snapshots.auto")}
          htmlFor="snapshots-auto"
          hint={
            <HelpHint label={t("settings.snapshots.auto")}>
              {t("settings.snapshots.autoHint")}
            </HelpHint>
          }
        >
          <div className="flex sm:justify-end">
            <Switch id="snapshots-auto" checked={auto} onCheckedChange={setAuto} />
          </div>
        </SettingRow>
        <SettingRow
          label={t("settings.snapshots.keep")}
          hint={
            <HelpHint label={t("settings.snapshots.keep")}>
              {t("settings.snapshots.keepHint")}
            </HelpHint>
          }
          className={cn(!auto && "opacity-50")}
        >
          <Select
            value={String(keep)}
            disabled={!auto}
            onValueChange={(value) => setKeep(Number(value))}
            aria-label={t("settings.snapshots.keep")}
            options={options.map((count) => ({
              value: String(count),
              label: t("settings.snapshots.keepValue", { count }),
            }))}
          />
        </SettingRow>
      </div>
    </SettingsSection>
  );
}
