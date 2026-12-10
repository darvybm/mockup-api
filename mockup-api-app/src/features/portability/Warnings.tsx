import { useTranslation } from "react-i18next";

import { IconWarning } from "@/components/icons";

import type { PortableWarning } from "./api";

/** "connection:Kafka" gives "Kafka": the piece's own name, without its kind. */
const pieceName = (item: string | null) => (item ? item.slice(item.indexOf(":") + 1) : "");

/** What a document leaves out or an import could not do, one line each. */
export function Warnings({ warnings }: { warnings: readonly PortableWarning[] }) {
  const { t } = useTranslation();
  if (warnings.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1.5 rounded-xl bg-warning/10 px-3.5 py-3 text-sm text-fg">
      {warnings.map((warning) => (
        <li key={`${warning.code}-${warning.item}-${warning.detail}`} className="flex gap-2">
          <IconWarning className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span className="min-w-0">
            {t(`portability.warnings.${warning.code}`, {
              item: pieceName(warning.item),
              detail: pieceName(warning.detail),
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}
