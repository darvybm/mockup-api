import { useTranslation } from "react-i18next";

import { Sparkline } from "@/components/ui/Sparkline";

import { dayLabels, type EndpointUsage } from "./usage";

/** An endpoint's requests over the last days: a sparkline and the total beside it. */
export function UsageTrend({
  usage,
  days,
  width = 88,
  height = 26,
  unit = false,
  quiet = false,
}: {
  usage: EndpointUsage;
  days: string[];
  width?: number;
  height?: number;
  /** Say "peticiones" after the total. */
  unit?: boolean;
  /** Take the size of the text around it, with a lighter total. */
  quiet?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language);
  return (
    <span className="flex items-center gap-2.5">
      <Sparkline
        values={usage.daily}
        labels={dayLabels(days, i18n.language)}
        formatValue={(value) =>
          t("endpoints.usage.requests", { count: value, formatted: number.format(value) })
        }
        label={t("endpoints.usage.trendLabel", {
          count: usage.requests,
          formatted: number.format(usage.requests),
          days: days.length,
        })}
        width={width}
        height={height}
      />
      <span className={quiet ? "text-fg-muted" : "text-sm text-fg-muted"}>
        <span
          className={
            quiet ? "font-medium text-fg tabular-nums" : "font-semibold text-fg tabular-nums"
          }
        >
          {number.format(usage.requests)}
        </span>
        {unit && ` ${t("endpoints.usage.requestsWord", { count: usage.requests })}`}
      </span>
    </span>
  );
}
