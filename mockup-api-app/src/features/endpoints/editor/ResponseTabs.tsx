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
import { statusTone } from "./constants";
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
    <div
      role="tablist"
      aria-label={t("editor.responses")}
      className="flex flex-wrap items-center gap-2"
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
              "group relative flex h-11 max-w-72 items-center gap-2.5 rounded-xl border pr-3.5 text-sm transition-colors",
              conditional ? "pl-1.5" : "pl-2",
              isSelected
                ? "border-fg bg-fg text-canvas"
                : "border-line bg-surface text-fg hover:border-line-strong",
              dragging === index && "opacity-40",
            )}
          >
            {dropHere && (
              <span
                aria-hidden
                className={cn(
                  "absolute inset-y-1 w-1 rounded-full bg-brand",
                  dragging > index ? "-left-[7px]" : "-right-[7px]",
                )}
              />
            )}
            {conditional && (
              <IconGrip
                className={cn(
                  "-mr-1 size-4 shrink-0 cursor-grab transition-colors",
                  isSelected ? "text-canvas/50" : "text-fg-subtle/60 group-hover:text-fg-subtle",
                )}
                aria-label={t("editor.dragHint")}
              />
            )}
            <span
              className={cn(
                "rounded-md px-1.5 py-0.5 font-mono text-xs font-semibold",
                isSelected ? "bg-canvas/15 text-canvas" : statusTone(response.statusCode),
              )}
            >
              {response.statusCode}
            </span>
            <span className="truncate font-medium">{response.name || t("editor.untitled")}</span>
            <span
              className={cn(
                "shrink-0 text-[11px]",
                conditional && "font-mono",
                isSelected ? "text-canvas/60" : "text-fg-subtle",
              )}
            >
              {conditional ? `#${index}` : t("editor.default")}
            </span>
            {counts.has(response.uid) && (
              <span
                title={t("endpoints.usage.shareTitle")}
                className={cn(
                  "shrink-0 rounded-md px-1.5 text-[11px] font-medium tabular-nums",
                  isSelected ? "bg-canvas/15 text-canvas/80" : "bg-subtle text-fg-muted",
                )}
              >
                {share(counts.get(response.uid) ?? 0, usage?.requests ?? 0)} %
              </span>
            )}
            {warn && <IconWarning className="size-4 shrink-0 text-warning" aria-hidden />}
          </button>
        );
      })}

      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={values.length >= LIMITS.responses}
          className="flex h-11 items-center gap-2 rounded-xl border-[1.5px] border-dashed border-line-strong px-3.5 text-sm font-medium text-fg-muted transition-colors hover:border-brand hover:text-fg disabled:opacity-50 data-[state=open]:border-brand data-[state=open]:text-fg"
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
