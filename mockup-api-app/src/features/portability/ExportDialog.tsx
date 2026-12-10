import { useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import { IconDownload } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { HelpHint } from "@/components/ui/HelpHint";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";

import { download, useExportDocument, type ExportRequest } from "./api";
import { recordsRanges, type PortableFormat } from "./document";
import { Warnings } from "./Warnings";

const FORMATS: readonly PortableFormat[] = ["YAML", "JSON"];
const STANDARDS: readonly PortableStandard[] = ["MOCKUPAPI", "ASYNCAPI"];
type PortableStandard = NonNullable<ExportRequest["standard"]>;

/**
 * Exports some pieces of the project, or all of it, as a MockupAPI document: the format, whether
 * resources carry their records, what the file holds, and a way to download or copy it.
 */
export function ExportDialog({
  projectId,
  open,
  onOpenChange,
  title,
  items,
  withRecords = false,
  asyncApi = false,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** The pieces to export; null for the whole project. */
  items: ExportRequest["items"];
  /** Whether what is exported has resources, so the records choice applies. */
  withRecords?: boolean;
  /** Whether what is exported has streams, so it can also be written as AsyncAPI. */
  asyncApi?: boolean;
}) {
  const { t } = useTranslation();
  const [format, setFormat] = useState<PortableFormat>("YAML");
  const [records, setRecords] = useState(true);
  const [standard, setStandard] = useState<PortableStandard>("MOCKUPAPI");
  const exported = useExportDocument(projectId, { items, records, format, standard }, open);
  const file = exported.data;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={title}
        className="max-w-2xl"
        footer={
          <>
            {file && (
              <CopyButton
                value={file.content}
                label={t("portability.export.copy")}
                className="mr-auto"
              />
            )}
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              disabled={!file}
              onClick={() => {
                if (!file) return;
                download(file.filename, file.content);
                toast.success(t("portability.export.downloaded"), file.filename);
                onOpenChange(false);
              }}
            >
              <IconDownload className="size-4" aria-hidden />
              {t("portability.export.download")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {asyncApi && (
                <>
                  <SegmentedControl
                    legend={t("portability.export.standard")}
                    name="export-standard"
                    value={standard}
                    onChange={setStandard}
                    options={STANDARDS.map((option) => ({
                      value: option,
                      label: t(`portability.export.standards.${option}`),
                    }))}
                  />
                  <HelpHint label={t("portability.export.standard")}>
                    {t("portability.export.standardHelp")}
                  </HelpHint>
                </>
              )}
              <SegmentedControl
                legend={t("portability.export.format")}
                name="export-format"
                value={format}
                onChange={setFormat}
                options={FORMATS.map((option) => ({ value: option, label: option }))}
              />
            </div>
            {withRecords && standard === "MOCKUPAPI" && (
              <label className="flex items-center gap-2 text-sm text-fg-muted">
                <Switch checked={records} onCheckedChange={setRecords} />
                {t("portability.export.records")}
                <HelpHint label={t("portability.export.records")}>
                  {t("portability.export.recordsHelp")}
                </HelpHint>
              </label>
            )}
          </div>
          {file ? (
            <>
              <div className="flex items-center justify-between gap-3 text-xs text-fg-subtle">
                <span className="truncate font-mono">{file.filename}</span>
                <span className="shrink-0 tabular-nums">
                  {sizeOf(new Blob([file.content]).size, t)}
                </span>
              </div>
              <CodeViewer
                key={`${standard}-${format}-${file.content.length}`}
                value={file.content}
                folded={(text) =>
                  recordsRanges(text).map(({ from, to, count }) => ({
                    from,
                    to,
                    label: t("portability.export.folded", { count }),
                  }))
                }
                language={format === "JSON" ? "json" : "text"}
                label={file.filename}
                maxHeight="22rem"
              />
              <Warnings warnings={file.warnings} />
            </>
          ) : exported.isError ? (
            <p className="text-sm text-danger">{t("portability.export.failed")}</p>
          ) : (
            <Skeleton className="h-72 rounded-xl" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const SIZE = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });

/** The file's size in KB, or in MB once it passes a thousand KB. */
function sizeOf(bytes: number, t: TFunction) {
  const kb = bytes / 1024;
  return kb < 1000
    ? t("portability.export.size", { value: SIZE.format(kb) })
    : t("portability.export.sizeMb", { value: SIZE.format(kb / 1024) });
}
