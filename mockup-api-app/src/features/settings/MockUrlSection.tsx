import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconLink, IconRefresh } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { mockBaseUrl, useRegeneratePublicId, type Project } from "@/features/projects/api";

import { SettingsSection } from "./SettingsSection";

/** The base URL clients call, with copy and a confirmed regenerate. */
export function MockUrlSection({ project }: { project: Project }) {
  const { t } = useTranslation();
  const regenerate = useRegeneratePublicId(project.id);
  const [confirming, setConfirming] = useState(false);
  const url = mockBaseUrl(project.publicId);

  return (
    <SettingsSection
      id="url"
      icon={IconLink}
      title={t("settings.sections.url")}
      help={t("settings.url.help")}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-subtle/60 pr-1.5 pl-3.5">
          <span className="min-w-0 flex-1 truncate font-mono text-sm">
            <span className="text-fg-subtle">
              {url.slice(0, url.length - project.publicId.length)}
            </span>
            <span className="font-semibold text-fg">{project.publicId}</span>
          </span>
          <CopyButton value={url} label={t("nav.copyMockUrl")} className="size-8" />
        </div>
        <Button
          variant="secondary"
          className="h-11 gap-2 rounded-xl"
          onClick={() => setConfirming(true)}
        >
          <IconRefresh className="size-4" aria-hidden />
          {t("settings.url.regenerate")}
        </Button>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent
          title={t("settings.url.confirmTitle")}
          description={t("settings.url.confirmDescription")}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                disabled={regenerate.isPending}
                onClick={() =>
                  regenerate.mutate(undefined, {
                    onSuccess: (saved) => {
                      setConfirming(false);
                      toast.success(t("settings.url.regenerated"), mockBaseUrl(saved.publicId));
                    },
                  })
                }
              >
                {t("settings.url.regenerate")}
              </Button>
            </>
          }
        />
      </Dialog>
    </SettingsSection>
  );
}
