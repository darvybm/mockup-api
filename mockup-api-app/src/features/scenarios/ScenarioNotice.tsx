import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { NavScenarios } from "@/components/icons";
import { cn } from "@/lib/cn";

import {
  useActiveScenario,
  useSetActiveScenario,
  type Scenario,
  type ScenarioStreamOverride,
  type ScenarioWebhookOverride,
} from "./api";
import { useScenarioParts } from "./scenario-parts";

type Scope =
  | { module: "resources" }
  | { module: "endpoints"; endpointId?: string; responseName?: (id: string) => string | undefined }
  | { module: "streams"; streamId?: string }
  | { module: "webhooks"; webhookId?: string };

/**
 * Says, inside a module, that the active scenario changes what it serves and how: on a list for
 * the module as a whole, on a detail page for that piece. Nothing when the scenario leaves it be.
 */
export function ScenarioNotice({
  projectId,
  className,
  ...scope
}: Scope & { projectId: string; className?: string }) {
  const { t } = useTranslation();
  const scenario = useActiveScenario(projectId);
  const setActive = useSetActiveScenario(projectId);
  const describe = useDetail();
  if (!scenario) return null;
  const detail = describe(scenario, scope);
  if (!detail) return null;

  return (
    <output
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-success/30 bg-success/8 px-4 py-2.5 text-sm",
        className,
      )}
    >
      <p className="flex min-w-0 flex-1 items-start gap-2.5">
        <NavScenarios className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
        <span className="min-w-0">
          <span className="font-medium text-fg">
            {t("scenarios.notice.title", { name: scenario.name })}
          </span>{" "}
          <span className="text-fg-muted">{detail}</span>
        </span>
      </p>
      <span className="flex shrink-0 items-center gap-1">
        <Link
          to={`/app/projects/${projectId}/scenarios/${scenario.id}`}
          className="rounded-lg px-2.5 py-1 font-medium text-fg transition-colors hover:bg-success/12"
        >
          {t("scenarios.notice.open")}
        </Link>
        <button
          type="button"
          disabled={setActive.isPending}
          onClick={() => setActive.mutate(null)}
          className="rounded-lg px-2.5 py-1 text-fg-muted transition-colors hover:bg-success/12 hover:text-fg disabled:opacity-60"
        >
          {t("scenarios.deactivate")}
        </button>
      </span>
    </output>
  );
}

/** Bits joined into one sentence, capitalized; null when there is nothing to say. */
function sentence(bits: (string | false | null | undefined)[]) {
  const kept = bits.filter((bit): bit is string => typeof bit === "string" && bit !== "");
  if (kept.length === 0) return null;
  const text = kept.join(", ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** The sentence a scope gets from a scenario, or null when the scenario does not touch it. */
function useDetail() {
  const { t, i18n } = useTranslation();
  const partsOf = useScenarioParts();
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
  const flow = (override: { paused: boolean; duplicateRate: number; disorderRate: number }) => [
    override.paused && t("scenarios.notice.paused"),
    override.duplicateRate > 0 &&
      t("scenarios.notice.duplicated", { value: number.format(override.duplicateRate) }),
    override.disorderRate > 0 &&
      t("scenarios.notice.disordered", { value: number.format(override.disorderRate) }),
  ];
  const stream = (override: ScenarioStreamOverride) => [
    override.speed !== 1 && t("scenarios.notice.speed", { value: number.format(override.speed) }),
    override.dropRate > 0 &&
      t("scenarios.notice.dropped", { value: number.format(override.dropRate) }),
    ...flow(override),
  ];
  const webhook = (override: ScenarioWebhookOverride) => [
    override.delayMs > 0 &&
      t("scenarios.notice.delay", { value: number.format(override.delayMs / 1000) }),
    ...flow(override),
  ];

  return (scenario: Scenario, scope: Scope): string | null => {
    const labels = new Map(partsOf(scenario).map((part) => [part.key, part.label]));
    switch (scope.module) {
      case "resources": {
        const data = scenario.data;
        if (!data) return null;
        const value =
          data.source === "TEMPLATE" && data.template
            ? t("scenarios.notice.dataTemplate", {
                name: t(`scenarios.templates.${data.template}.name`),
              })
            : data.source === "SNAPSHOT"
              ? t("scenarios.notice.dataSnapshot", { name: data.snapshotName ?? "" })
              : t("scenarios.notice.dataCopy");
        return t("scenarios.notice.data", { value });
      }
      case "endpoints": {
        const network = labels.get("network");
        const common = [
          network !== t("scenarios.parts.networkCalm") && network,
          labels.get("auth"),
        ];
        if (scope.endpointId) {
          const forced = scenario.endpoints.find((item) => item.endpointId === scope.endpointId);
          const name = forced && scope.responseName?.(forced.responseId);
          return sentence([
            ...common,
            forced &&
              (name ? t("scenarios.notice.forcedNamed", { name }) : t("scenarios.notice.forced")),
          ]);
        }
        return sentence([
          ...common,
          scenario.endpoints.length > 0 &&
            t("scenarios.notice.forcedCount", { count: scenario.endpoints.length }),
        ]);
      }
      case "streams": {
        if (scope.streamId) {
          const override = scenario.streams.find((item) => item.streamId === scope.streamId);
          return override ? sentence(stream(override)) : null;
        }
        return scenario.streams.length > 0
          ? t("scenarios.notice.streams", { count: scenario.streams.length })
          : null;
      }
      case "webhooks": {
        if (scope.webhookId) {
          const override = scenario.webhooks.find((item) => item.webhookId === scope.webhookId);
          return override ? sentence(webhook(override)) : null;
        }
        return scenario.webhooks.length > 0
          ? t("scenarios.notice.webhooks", { count: scenario.webhooks.length })
          : null;
      }
      default:
        return null;
    }
  };
}
