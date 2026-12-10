import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconUpload } from "@/components/icons";
import { cn } from "@/lib/cn";

import type { ImportResponse } from "./api";
import { ImportDialog } from "./ImportDialog";

/** "Importar" next to a list's create button, with its dialog: any piece, or several, go in. */
export function ImportButton({
  projectId,
  onImported,
  className,
}: {
  /** Null to import a whole project as a new one. */
  projectId: string | null;
  onImported?: (response: ImportResponse) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-[15px] font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg",
          className,
        )}
      >
        <IconUpload className="size-[18px]" aria-hidden />
        {t("portability.menuImport")}
      </button>
      <ImportDialog
        projectId={projectId}
        open={open}
        onOpenChange={setOpen}
        onImported={onImported}
      />
    </>
  );
}
