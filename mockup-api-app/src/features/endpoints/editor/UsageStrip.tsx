import { useTranslation } from "react-i18next";

import { HelpHint } from "@/components/ui/HelpHint";

import { share, type EndpointUsage } from "../usage";
import { UsageTrend } from "../UsageTrend";

/**
 * The endpoint's usage over the last days, at the foot of the route card: the trend, the
 * requests, the share of errors and the average latency.
 */
export function UsageStrip({
  usage,
  days,
  loading,
}: {
  usage: EndpointUsage | undefined;
  days: string[];
  loading: boolean;
}) {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-sm">
      <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-fg-subtle uppercase">
        {t("endpoints.usage.lastDays", { days: days.length || 7 })}
      </span>
      {usage ? (
        <>
          <UsageTrend usage={usage} days={days} width={140} height={30} unit />
          <span className="border-l border-line pl-4 text-fg-muted">
            <span className="font-semibold text-fg tabular-nums">
              {number.format(share(usage.errors, usage.requests))} %
            </span>{" "}
            {t("endpoints.usage.errors")}
          </span>
          <span className="border-l border-line pl-4 text-fg-muted">
            <span className="font-semibold text-fg tabular-nums">
              {number.format(usage.avgLatencyMs)} ms
            </span>{" "}
            {t("endpoints.usage.latency")}
          </span>
        </>
      ) : (
        !loading && (
          <span className="flex items-center gap-1.5 text-fg-subtle">
            {t("endpoints.usage.noData")}
            <HelpHint label={t("endpoints.usage.noDataLabel")}>
              {t("endpoints.usage.noDataHelp")}
            </HelpHint>
          </span>
        )
      )}
    </div>
  );
}
