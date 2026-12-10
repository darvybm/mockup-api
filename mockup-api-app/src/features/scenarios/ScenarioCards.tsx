import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { IconCopy, IconDelete, IconEdit, IconMore, NavScenarios } from "@/components/icons";
import { CopyButton } from "@/components/ui/CopyButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { toast } from "@/components/ui/toast";

import { SCENARIO_HEADER, type Scenario } from "./api";
import { PART_ICONS } from "./part-icons";
import { useScenarioParts } from "./scenario-parts";

export type ScenarioIntent = "toggle" | "rename" | "delete";

interface CardProps {
  scenario: Scenario;
  projectId: string;
  pending: boolean;
  onAction: (intent: ScenarioIntent, scenario: Scenario) => void;
}

const BUTTON =
  "relative inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-subtle disabled:opacity-60";

/** What the scenario changes, one chip per part with its module's icon. */
export function PartChips({ scenario }: { scenario: Scenario }) {
  const { t } = useTranslation();
  const parts = useScenarioParts()(scenario);
  if (parts.length === 0) {
    return <span className="text-sm text-fg-subtle">{t("scenarios.parts.none")}</span>;
  }
  return (
    <ul aria-label={t("scenarios.parts.label")} className="flex flex-wrap gap-1.5">
      {parts.map((part) => {
        const Icon = PART_ICONS[part.key];
        return (
          <li
            key={part.key}
            className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-subtle px-2 text-[13px] text-fg-muted"
          >
            <Icon className="size-3.5 shrink-0 text-fg-subtle" aria-hidden />
            {part.label}
          </li>
        );
      })}
    </ul>
  );
}

function Menu({ scenario, onAction }: Pick<CardProps, "scenario" | "onAction">) {
  const { t } = useTranslation();
  const header = `${SCENARIO_HEADER}: ${scenario.slug}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("scenarios.actions", { name: scenario.name })}
        className="relative grid size-9 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle data-[state=open]:text-fg"
      >
        <IconMore className="size-5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          icon={<IconCopy />}
          onSelect={() =>
            void navigator.clipboard
              .writeText(header)
              .then(() => toast.success(t("scenarios.toasts.headerCopied"), header))
          }
        >
          {t("scenarios.copyHeader")}
        </DropdownMenuItem>
        <DropdownMenuItem icon={<IconEdit />} onSelect={() => onAction("rename", scenario)}>
          {t("scenarios.rename")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          tone="danger"
          icon={<IconDelete />}
          onSelect={() => onAction("delete", scenario)}
        >
          {t("scenarios.delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The scenario every request is answered with: on top, with its header at hand. */
export function ActiveScenarioCard({ scenario, projectId, pending, onAction }: CardProps) {
  const { t } = useTranslation();
  const header = `${SCENARIO_HEADER}: ${scenario.slug}`;
  return (
    <section
      aria-label={t("scenarios.activeLabel")}
      className="relative flex flex-col gap-4 rounded-2xl bg-surface px-5 py-5 shadow-card transition-shadow hover:shadow-card-hover"
    >
      <div className="flex items-start gap-4">
        <NavScenarios className="mt-1 size-5 shrink-0 text-success" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              to={`/app/projects/${projectId}/scenarios/${scenario.id}`}
              className="text-lg font-semibold break-words text-fg after:absolute after:inset-0 after:rounded-2xl"
            >
              {scenario.name}
            </Link>
            <span className="rounded-full bg-success/12 px-2 py-0.5 text-xs font-medium text-success">
              {t("scenarios.active")}
            </span>
          </span>
          <PartChips scenario={scenario} />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={pending}
            onClick={() => onAction("toggle", scenario)}
            className={BUTTON}
          >
            {t("scenarios.deactivate")}
          </button>
          <Menu scenario={scenario} onAction={onAction} />
        </div>
      </div>
      <div className="relative flex min-w-0 items-center gap-2 rounded-lg bg-subtle/70 py-1.5 pr-1.5 pl-3 font-mono text-[13px] sm:ml-9">
        <span className="min-w-0 flex-1 truncate">
          <span className="text-fg-muted">{SCENARIO_HEADER}:</span>{" "}
          <span className="text-brand-text">{scenario.slug}</span>
        </span>
        <CopyButton value={header} label={t("scenarios.copyHeader")} className="size-8" />
      </div>
    </section>
  );
}

/** A scenario that is not in use, ready to be switched on or opened. */
export function ScenarioCard({ scenario, projectId, pending, onAction }: CardProps) {
  const { t } = useTranslation();
  return (
    <div className="relative flex items-start gap-4 rounded-2xl bg-surface px-5 py-4 shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card-hover">
      <NavScenarios className="mt-0.5 size-5 shrink-0 text-fg-subtle" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link
            to={`/app/projects/${projectId}/scenarios/${scenario.id}`}
            className="min-w-0 text-[15px] font-semibold break-words text-fg after:absolute after:inset-0 after:rounded-2xl"
          >
            {scenario.name}
          </Link>
          <code className="rounded-md bg-subtle px-1.5 py-0.5 font-mono text-xs text-fg-muted">
            {scenario.slug}
          </code>
        </span>
        <PartChips scenario={scenario} />
      </div>
      <div className="flex shrink-0 items-center gap-1 self-center">
        <button
          type="button"
          disabled={pending}
          onClick={() => onAction("toggle", scenario)}
          aria-label={t("scenarios.activateNamed", { name: scenario.name })}
          className={BUTTON}
        >
          {t("scenarios.activate")}
        </button>
        <Menu scenario={scenario} onAction={onAction} />
      </div>
    </div>
  );
}
