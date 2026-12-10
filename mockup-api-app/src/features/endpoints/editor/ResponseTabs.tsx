import { useState } from "react";
import { useFormContext, useWatch, type UseFieldArrayReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { IconChevronDown, IconGrip, IconPlus, IconWarning } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { cn } from "@/lib/cn";

import { share, type EndpointUsage } from "../usage";
import { statusText, statusTone } from "./constants";
import { LIMITS, pathParams, unreachableResponses, type EndpointFormValues } from "./endpoint-form";
import {
  RESPONSE_TEMPLATES,
  responseFromTemplate,
  TEMPLATE_STATUS,
  type ResponseTemplate,
} from "./response-templates";

/**
 * The endpoint's responses as tabs: the default one first, then the conditional ones in priority
 * order (drag a tab by its grip to change it; an earlier one wins), and a menu to add another,
 * blank or from a template.
 */
export function ResponseTabs({
  responses,
  selected,
  onSelect,
  invalid,
  usage,
}: {
  responses: UseFieldArrayReturn<EndpointFormValues, "responses">;
  selected: number;
  onSelect: (index: number) => void;
  invalid: ReadonlySet<number>;
  /** Usage of the endpoint, to show how often each response answered. */
  usage?: EndpointUsage;
}) {
  const { t } = useTranslation();
  const { control } = useFormContext<EndpointFormValues>();
  const values = useWatch({ control, name: "responses" });
  const path = useWatch({ control, name: "pathTemplate" });
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const unreachable = unreachableResponses(values);
  const counts = new Map(usage?.responses.map((entry) => [entry.responseId, entry.count]));

  const move = (from: number, to: number) => {
    if (to < 1 || to >= values.length || from === to) return;
    responses.move(from, to);
    onSelect(to);
  };

  const endDrag = () => {
    setDragging(null);
    setOver(null);
  };

  const add = (template: ResponseTemplate) => {
    const name =
      template === "blank" ? t("editor.newResponseName") : t(`editor.templates.${template}`);
    responses.append(responseFromTemplate(template, name, pathParams(path)));
    onSelect(values.length);
  };

  return (
    <div className="-ml-2 flex items-center gap-4">
      <div
        role="tablist"
        aria-label={t("editor.responses")}
        className="scrollbar-none flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overflow-y-hidden"
      >
        {responses.fields.map((field, index) => {
          const response = values[index] ?? field;
          const isSelected = index === selected;
          const conditional = !response.defaultResponse;
          const warn = invalid.has(index) || unreachable.has(index);
          // Where the dragged tab would land: before this one when moving left, after it when right.
          const dropHere = dragging !== null && over === index && dragging !== index;
          return (
            <button
              key={field.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              draggable={conditional}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", String(index));
                setDragging(index);
              }}
              onDragEnd={endDrag}
              onDragOver={(event) => {
                if (!conditional || dragging === null) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                if (over !== index) setOver(index);
              }}
              onDragLeave={() => over === index && setOver(null)}
              onDrop={(event) => {
                event.preventDefault();
                if (dragging !== null) move(dragging, index);
                endDrag();
              }}
              onClick={() => onSelect(index)}
              className={cn(
                "group relative flex h-11 max-w-80 shrink-0 items-center gap-2 rounded-t-lg px-3 text-sm whitespace-nowrap transition-colors",
                isSelected
                  ? "font-semibold text-fg"
                  : "text-fg-muted hover:bg-surface hover:text-fg dark:hover:bg-subtle",
                dragging === index && "opacity-40",
              )}
            >
              {isSelected && (
                <span
                  aria-hidden
                  className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-brand"
                />
              )}
              {dropHere && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-y-1 w-1 rounded-full bg-brand",
                    dragging > index ? "-left-1" : "-right-1",
                  )}
                />
              )}
              {conditional && (
                <IconGrip
                  className={cn(
                    "mr-1 size-4 shrink-0 cursor-grab text-fg-subtle/70 transition-colors group-hover:text-fg-muted",
                  )}
                  aria-label={t("editor.dragHint")}
                />
              )}
              <span
                className={cn(
                  "font-mono text-[13px] font-semibold",
                  statusText(response.statusCode),
                )}
              >
                {response.statusCode}
              </span>
              <span className="truncate">{response.name || t("editor.untitled")}</span>
              <span
                className={cn(
                  "shrink-0 text-xs font-normal text-fg-subtle",
                  conditional && "font-mono",
                )}
              >
                {conditional ? `#${index}` : t("editor.default")}
              </span>
              {counts.has(response.uid) && (
                <span
                  title={t("endpoints.usage.shareTitle")}
                  className={cn("shrink-0 text-xs font-normal text-fg-subtle tabular-nums")}
                >
                  {share(counts.get(response.uid) ?? 0, usage?.requests ?? 0)} %
                </span>
              )}
              {warn && <IconWarning className="size-4 shrink-0 text-warning" aria-hidden />}
            </button>
          );
        })}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={values.length >= LIMITS.responses}
          className="flex h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-sm whitespace-nowrap text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-50 data-[state=open]:bg-subtle data-[state=open]:text-fg"
        >
          <IconPlus className="size-4" aria-hidden />
          {t("editor.addResponse")}
          <IconChevronDown className="size-4 text-fg-subtle" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuItem icon={<IconPlus className="size-4" />} onSelect={() => add("blank")}>
            {t("editor.templates.blank")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{t("editor.templates.label")}</DropdownMenuLabel>
          {RESPONSE_TEMPLATES.filter((template) => template !== "blank").map((template) => (
            <DropdownMenuItem key={template} onSelect={() => add(template)}>
              <span
                className={cn(
                  "w-11 shrink-0 rounded-md py-0.5 text-center font-mono text-xs font-semibold",
                  statusTone(TEMPLATE_STATUS[template]),
                )}
              >
                {TEMPLATE_STATUS[template]}
              </span>
              <span className="truncate">{t(`editor.templates.${template}`)}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
