import { useTranslation } from "react-i18next";

import type { Scenario } from "./api";

export type PartKey = "data" | "network" | "auth" | "endpoints" | "streams" | "webhooks";

export interface ScenarioPart {
  key: PartKey;
  /** A few words: "Listas vacías", "Latencia 1,5 s", "2 endpoints". */
  label: string;
}

/** What a scenario changes, part by part, in the words the screens show. */
export function useScenarioParts() {
  const { t, i18n } = useTranslation();
  const seconds = (ms: number) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(ms / 1000);

  const networkLabel = (network: NonNullable<Scenario["network"]>) => {
    if (network.offline) return t("scenarios.parts.offline");
    if (network.errorRate >= 100) return t("scenarios.parts.down", { status: network.errorStatus });
    const bits = [
      network.latencyMs + network.jitterMs > 0 &&
        t("scenarios.parts.latency", {
          value:
            network.jitterMs > 0
              ? `${seconds(network.latencyMs)}-${seconds(network.latencyMs + network.jitterMs)}`
              : seconds(network.latencyMs),
        }),
      network.errorRate > 0 && t("scenarios.parts.errors", { value: network.errorRate }),
      network.timeoutRate > 0 && t("scenarios.parts.timeouts", { value: network.timeoutRate }),
      network.rateLimitPerMinute !== null &&
        t("scenarios.parts.rateLimit", { value: network.rateLimitPerMinute }),
    ].filter((bit): bit is string => typeof bit === "string");
    return bits.length > 0 ? bits.join(", ") : t("scenarios.parts.networkCalm");
  };

  return (scenario: Scenario): ScenarioPart[] => {
    const parts: ScenarioPart[] = [];
    const { data } = scenario;
    if (data) {
      const value =
        data.source === "TEMPLATE" && data.template
          ? t(`scenarios.templates.${data.template}.name`)
          : data.source === "SNAPSHOT"
            ? t("scenarios.parts.snapshot", { name: data.snapshotName ?? "" })
            : t("scenarios.parts.copy");
      // Says it is the resources' records, not the endpoints' responses or the streams' events.
      parts.push({ key: "data", label: t("scenarios.parts.data", { value }) });
    }
    if (scenario.network) parts.push({ key: "network", label: networkLabel(scenario.network) });
    if (scenario.auth)
      parts.push({ key: "auth", label: t(`scenarios.auth.${scenario.auth}.short`) });
    if (scenario.endpoints.length > 0) {
      parts.push({
        key: "endpoints",
        label: t("scenarios.parts.endpoints", { count: scenario.endpoints.length }),
      });
    }
    if (scenario.streams.length > 0) {
      parts.push({
        key: "streams",
        label: t("scenarios.parts.streams", { count: scenario.streams.length }),
      });
    }
    if (scenario.webhooks.length > 0) {
      parts.push({
        key: "webhooks",
        label: t("scenarios.parts.webhooks", { count: scenario.webhooks.length }),
      });
    }
    return parts;
  };
}
