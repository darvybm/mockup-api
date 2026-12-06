import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconRefresh, IconServer } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { cn } from "@/lib/cn";

import { db } from "./db";
import { currentScenario, SCENARIOS, setScenario, type Scenario } from "./scenarios";

/** Floating control shown in mock mode: pick a scenario or restore the sample data. */
export function MockToolbar() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [scenario, setActive] = useState<Scenario>(currentScenario);

  const choose = (next: Scenario) => {
    setScenario(next);
    setActive(next);
    void queryClient.invalidateQueries();
  };

  const reset = () => {
    db.reset();
    queryClient.clear();
    globalThis.location.reload();
  };

  return (
    <div className="fixed bottom-4 left-4 z-40 lg:left-[17rem]">
      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-2 rounded-full border border-line bg-surface py-1.5 pr-3 pl-2 text-xs font-medium shadow-overlay transition-colors hover:border-line-strong">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-brand" />
          </span>
          {t("mocks.badge")}
          {scenario !== "normal" && (
            <span className="border-l border-line pl-2 text-fg-subtle">
              {t(`mocks.scenarios.${scenario}`)}
            </span>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-64">
          <DropdownMenuLabel className="flex items-start gap-2">
            <IconServer className="mt-0.5 size-4 shrink-0" />
            {t("mocks.description")}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{t("mocks.scenario")}</DropdownMenuLabel>
          {SCENARIOS.map((option) => (
            <DropdownMenuItem
              key={option}
              onSelect={() => choose(option)}
              icon={
                <span
                  className={cn(
                    "size-2 rounded-full border border-fg-subtle",
                    option === scenario && "border-brand bg-brand",
                  )}
                />
              }
            >
              {t(`mocks.scenarios.${option}`)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem icon={<IconRefresh />} onSelect={reset}>
            {t("mocks.reset")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
