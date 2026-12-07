import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { IconDelete, IconWarning } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { toast } from "@/components/ui/toast";
import { useDeleteProject, type Project } from "@/features/projects/api";

import { SettingsSection } from "./SettingsSection";

/** Deleting the project, confirmed by typing its name. */
export function DangerSection({ project }: { project: Project }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const remove = useDeleteProject(project.id);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === project.name;

  return (
    <SettingsSection
      id="danger"
      icon={IconWarning}
      title={t("settings.sections.danger")}
      tone="danger"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-0.5">
          <p className="text-sm font-medium">{t("settings.danger.delete")}</p>
          <p className="text-sm text-fg-muted">
            {t("settings.danger.deleteSummary", { count: project.endpointCount })}
          </p>
        </div>
        <Button
          variant="secondary"
          className="gap-2 border-danger/40 text-danger hover:bg-danger/10"
          onClick={() => {
            setTyped("");
            setConfirming(true);
          }}
        >
          <IconDelete className="size-4" aria-hidden />
          {t("settings.danger.delete")}
        </Button>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent
          title={t("settings.danger.confirmTitle", { name: project.name })}
          description={t("settings.danger.confirmDescription", { count: project.endpointCount })}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                className="bg-danger text-white hover:bg-danger/90"
                disabled={!matches || remove.isPending}
                onClick={() =>
                  remove.mutate(undefined, {
                    onSuccess: () => {
                      toast.success(t("settings.danger.deleted"), project.name);
                      void navigate("/app/projects", { replace: true });
                    },
                  })
                }
              >
                {t("settings.danger.delete")}
              </Button>
            </>
          }
        >
          <Field label={t("settings.danger.typeName", { name: project.name })}>
            {(control) => (
              <Input
                {...control}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </Field>
        </DialogContent>
      </Dialog>
    </SettingsSection>
  );
}
