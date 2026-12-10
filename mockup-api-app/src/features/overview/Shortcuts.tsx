import type { ComponentType, SVGProps } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import {
  IconArrowRight,
  IconChevronRight,
  NavConsole,
  NavDocs,
  NavEndpoints,
  NavInspector,
  NavResources,
  NavScenarios,
  NavStreams,
  NavWebhooks,
} from "@/components/icons";
import { HelpHint } from "@/components/ui/HelpHint";
import { cn } from "@/lib/cn";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

type ActionKey =
  "rest" | "custom" | "realtime" | "notify" | "failures" | "request" | "watch" | "share";

const ACTIONS: { key: ActionKey; icon: Icon; to: string }[] = [
  { key: "rest", icon: NavResources, to: "resources?new=1" },
  { key: "custom", icon: NavEndpoints, to: "endpoints?new=1" },
  { key: "realtime", icon: NavStreams, to: "streams?new=1" },
  { key: "notify", icon: NavWebhooks, to: "webhooks?new=1" },
  { key: "failures", icon: NavScenarios, to: "scenarios?new=1&preset=FLAKY_SERVER" },
  { key: "request", icon: NavConsole, to: "console" },
  { key: "watch", icon: NavInspector, to: "inspector" },
  { key: "share", icon: NavDocs, to: "docs" },
];

/**
 * What people come to do, said as the goal and not as the section: a question, and the answers
 * as pills that flow in lines, each going straight to where it is done (with the dialog to create
 * it open when there is one). No card around: it sits on the page.
 */
export function QuickActions({ base }: { base: string }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="actions-title" className="flex flex-col gap-5">
      <h2 id="actions-title" className="text-[15px] font-semibold">
        {t("overview.actions.title")}
      </h2>
      <ul className="flex flex-wrap gap-2.5">
        {ACTIONS.map(({ key, icon: Glyph, to }) => (
          <li key={key}>
            <Link
              to={`${base}/${to}`}
              title={t(`overview.actions.items.${key}.hint`)}
              className="group inline-flex h-11 items-center gap-2.5 rounded-full border border-line-strong bg-surface/70 pr-3 pl-4 text-sm font-medium text-fg backdrop-blur-sm transition-[border-color,color,box-shadow] duration-200 hover:border-brand hover:text-brand-text hover:shadow-card"
            >
              <Glyph
                className="size-[18px] text-fg-subtle transition-colors duration-200 group-hover:text-brand-text"
                aria-hidden
              />
              {t(`overview.actions.items.${key}.title`)}
              <IconArrowRight
                className="size-4 text-fg-subtle transition-[color,translate] duration-200 group-hover:translate-x-0.5 group-hover:text-brand-text"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export interface Idea {
  key: string;
  text: string;
  action: string;
  to: string;
  tone?: "default" | "warning";
}

/**
 * A few suggestions from how the project stands, as a light list beside the question: a line of
 * the brand on the left, each idea and the step that follows it. No card either.
 */
export function Ideas({ ideas }: { ideas: Idea[] }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="ideas-title" className="flex flex-col gap-5">
      <span className="flex items-center gap-1.5">
        <h2 id="ideas-title" className="text-[15px] font-semibold">
          {t("overview.ideas.title")}
        </h2>
        <HelpHint label={t("overview.ideas.title")}>{t("overview.ideas.help")}</HelpHint>
      </span>
      {ideas.length === 0 ? (
        <p className="text-sm text-fg-subtle">{t("overview.ideas.none")}</p>
      ) : (
        <ul className="flex flex-col gap-3 border-l-2 border-brand/30 pl-4">
          {ideas.map((idea) => (
            <li key={idea.key}>
              <p
                className={cn(
                  "text-sm leading-relaxed",
                  idea.tone === "warning" ? "text-fg" : "text-fg-muted",
                )}
              >
                {idea.tone === "warning" && (
                  <span
                    aria-hidden
                    className="mr-2 inline-block size-1.5 rounded-full bg-warning align-middle"
                  />
                )}
                {idea.text}{" "}
                <Link
                  to={idea.to}
                  className="inline-flex items-center gap-0.5 font-medium whitespace-nowrap text-brand-text hover:underline"
                >
                  {idea.action}
                  <IconChevronRight className="size-3.5" aria-hidden />
                </Link>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
