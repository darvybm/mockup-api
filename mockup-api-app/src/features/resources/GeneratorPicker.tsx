import { Popover } from "radix-ui";
import { useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";

import { IconCheck, IconChevronDown } from "@/components/icons";
import { SearchInput } from "@/components/ui/SearchInput";
import { cn } from "@/lib/cn";

import type { ResourceSummary } from "./api";
import {
  FIXED,
  GENERATOR_BY_KEY,
  GENERATORS,
  ONE_OF,
  ONE_OF_TYPES,
  REFERENCE_TYPES,
  type Generator,
  type GeneratorCategory,
} from "./generators";
import { emptySource } from "./field-rules";
import type { FieldType, ResourceField } from "./resource-fields";
import { formatArgs } from "./template";

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

const NO_GENERATORS: readonly Generator[] = [];

/** A first value for a fixed field of a type. */
const FIXED_DEFAULTS: Partial<Record<FieldType, unknown>> = {
  INTEGER: 0,
  NUMBER: 0,
  BOOLEAN: true,
  ARRAY: [],
};

/** What the picker changes on a field when an option is chosen. */
export type SourcePatch = Pick<ResourceField, "type" | "generator" | "args" | "references"> &
  Partial<Pick<ResourceField, "value" | "fields" | "items">>;

/**
 * A value the field can take from outside the catalog, such as a trait of the source that
 * sends a stream's event. It is picked as is, with its generator and arguments.
 */
export interface LinkOption {
  id: string;
  label: string;
  code: string;
  example?: string | undefined;
  type: FieldType;
  generator: string;
  args: string[];
}

const NO_LINKS: readonly LinkOption[] = [];

/** Whether a field takes a link's value. */
const takes = (field: ResourceField, option: LinkOption) =>
  field.generator === option.generator &&
  JSON.stringify(field.args) === JSON.stringify(option.args);

/** Whether a field takes something of the source, which the editor offers as links. */
const isSourceLink = (field: ResourceField) => field.generator?.startsWith("source.") ?? false;

/** What an object or a list holds, when it is built from fields rather than a value. */
function useStructureLabel() {
  const { t } = useTranslation();
  return (field: ResourceField) =>
    field.type === "OBJECT"
      ? t("resources.field.subfields", { count: field.fields?.length ?? 0 })
      : field.type === "ARRAY"
        ? t("resources.field.listOf", {
            type: t(`resources.types.${field.items?.type ?? "STRING"}`).toLowerCase(),
          })
        : null;
}

/** How a field makes its values, in one line: "faker commerce.price(5, 60)". */
export function SourceLabel({
  field,
  siblings,
  broken = false,
}: {
  field: ResourceField;
  siblings: ResourceSummary[];
  /** It takes something its source no longer has. */
  broken?: boolean;
}) {
  const { t } = useTranslation();
  const structureLabel = useStructureLabel();
  const generator = field.generator ? GENERATOR_BY_KEY.get(field.generator) : undefined;
  const streamGenerator = generator?.category === "stream" ? generator : undefined;
  const [prefix, body] = isSourceLink(field)
    ? [
        t("resources.source.sourceShort"),
        typeof field.args[0] === "string"
          ? field.args[0]
          : field.generator === "source.status"
            ? t("resources.source.status")
            : t("resources.source.sourceId"),
      ]
    : field.references
      ? [
          t("resources.source.ref"),
          siblings.find((sibling) => sibling.basePath === field.references)?.name ??
            field.references,
        ]
      : field.generator === ONE_OF
        ? [t("resources.source.oneOfShort"), formatArgs(field.args).slice(1, -1)]
        : field.generator === FIXED
          ? [t("resources.source.fixedShort"), JSON.stringify(field.value ?? null)]
          : streamGenerator
            ? [
                t(`resources.generators.${streamGenerator.key}`),
                formatArgs(field.args).slice(1, -1),
              ]
            : field.generator
              ? ["faker", `${field.generator}${formatArgs(field.args)}`]
              : [null, structureLabel(field) ?? t("resources.source.automatic")];
  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      {prefix && <span className="shrink-0 text-xs text-fg-subtle">{prefix}</span>}
      <span
        className={cn(
          "truncate",
          prefix ? "font-mono text-[13px]" : "text-sm text-fg-muted",
          broken && "text-danger line-through",
        )}
      >
        {body}
      </span>
    </span>
  );
}

interface Option {
  id: string;
  label: string;
  /** Monospaced detail, such as the Faker.js path. */
  code?: string;
  example?: string | undefined;
  selected: boolean;
  patch: SourcePatch;
  /** Opens the field's rules after picking, to fill in what the option needs. */
  needsRules?: boolean;
}

/**
 * How a field makes its values: a Faker.js generator, one of a list, a fixed value, a relation
 * to another resource, or a plain value of its type. The catalog is searchable; without a search
 * it lists the generators of the field's type, and a search looks through every type.
 */
export function GeneratorPicker({
  field,
  siblings,
  onPick,
  disabled,
  label,
  extra = NO_GENERATORS,
  links = NO_LINKS,
}: {
  field: ResourceField;
  siblings: ResourceSummary[];
  onPick: (patch: SourcePatch, needsRules: boolean) => void;
  disabled?: boolean;
  label: string;
  /** Generators offered besides the catalog, listed first, such as a stream's signals. */
  extra?: readonly Generator[];
  /** Values taken from elsewhere, offered before everything else, such as a stream's source. */
  links?: readonly LinkOption[];
}) {
  const { t } = useTranslation();
  const structureLabel = useStructureLabel();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const term = normalize(query.trim());
  const type = field.type;

  const labelOf = (generator: Generator) => t(`resources.generators.${generator.key}`);
  const matches = (...texts: string[]) =>
    !term || texts.some((text) => normalize(text).includes(term));

  const special: Option[] = [
    {
      id: "auto",
      label: structureLabel(field) ?? t("resources.source.automatic"),
      example: t(`resources.types.${type}`),
      selected: !field.generator && !field.references,
      patch: {
        ...emptySource(type),
        fields: field.fields ?? emptySource(type).fields,
        items: field.items ?? emptySource(type).items,
      },
    },
    ...(ONE_OF_TYPES.includes(type)
      ? [
          {
            id: ONE_OF,
            label: t("resources.source.oneOf"),
            code: "oneOf",
            selected: field.generator === ONE_OF,
            patch: { ...emptySource(type), generator: ONE_OF },
            needsRules: true,
          },
        ]
      : []),
    ...(type === "OBJECT"
      ? []
      : [
          {
            id: FIXED,
            label: t("resources.source.fixed"),
            code: "fixed",
            selected: field.generator === FIXED,
            patch: { ...emptySource(type), generator: FIXED, value: FIXED_DEFAULTS[type] ?? "" },
            needsRules: true,
          },
        ]),
  ].filter((option) => matches(option.label, option.code ?? ""));

  const relations: Option[] = REFERENCE_TYPES.includes(type)
    ? siblings
        .filter((sibling) => matches(sibling.name, sibling.basePath))
        .map((sibling) => ({
          id: `ref:${sibling.basePath}`,
          label: t("resources.source.relation", { name: sibling.name }),
          code: sibling.basePath,
          selected: field.references === sibling.basePath,
          patch: { ...emptySource(type), references: sibling.basePath },
        }))
    : [];

  const catalog = [...extra, ...GENERATORS].filter((generator) =>
    term
      ? matches(generator.key, labelOf(generator), t(`resources.categories.${generator.category}`))
      : generator.type === type,
  );
  const groups = new Map<GeneratorCategory, Option[]>();
  for (const generator of catalog) {
    const options = groups.get(generator.category) ?? [];
    options.push({
      id: generator.key,
      label: labelOf(generator),
      code: generator.key,
      example: generator.example,
      selected: field.generator === generator.key,
      patch: { ...emptySource(generator.type), generator: generator.key },
    });
    groups.set(generator.category, options);
  }

  const linked: Option[] = links
    .filter((option) => matches(option.label, option.code))
    .map((option) => ({
      id: option.id,
      label: option.label,
      code: option.code,
      example: option.example,
      selected: takes(field, option),
      patch: { ...emptySource(option.type), generator: option.generator, args: option.args },
    }));
  const broken =
    links.length > 0 && isSourceLink(field) && !links.some((option) => takes(field, option));

  const sections: Array<{ title: string; options: Option[] }> = [
    { title: t("resources.source.fromSource"), options: linked },
    { title: t("resources.source.special"), options: special },
    { title: t("resources.source.relations"), options: relations },
    ...[...groups].map(([category, options]) => ({
      title: t(`resources.categories.${category}`),
      options,
    })),
  ].filter((section) => section.options.length > 0);
  const flat = sections.flatMap((section) => section.options);

  const pick = (option: Option) => {
    onPick(option.patch, option.needsRules ?? false);
    setOpen(false);
    setQuery("");
  };

  // Arrows move through the options; Enter in the search picks the first one.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      const first = flat[0];
      if (first) {
        event.preventDefault();
        pick(first);
      }
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const options = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-option]")];
    const at = options.findIndex((option) => option === document.activeElement);
    const next = event.key === "ArrowDown" ? Math.min(at + 1, options.length - 1) : at - 1;
    event.preventDefault();
    if (next < 0) event.currentTarget.querySelector("input")?.focus();
    else options[next]?.focus();
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <Popover.Trigger
        disabled={disabled}
        aria-label={label}
        aria-invalid={broken || undefined}
        title={broken ? t("resources.source.missingLink") : undefined}
        className="flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 text-left transition-colors hover:border-line-strong focus-visible:border-brand focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger data-[state=open]:border-brand"
      >
        <SourceLabel field={field} siblings={siblings} broken={broken} />
        <IconChevronDown className="size-4 shrink-0 text-fg-subtle" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onKeyDown={onKeyDown}
          className="z-50 flex max-h-(--radix-popover-content-available-height) w-[min(26rem,calc(100vw-1.5rem))] flex-col gap-2 rounded-xl border border-line bg-surface p-2 shadow-overlay data-[state=open]:animate-pop-in"
        >
          <SearchInput
            value={query}
            onChange={setQuery}
            label={t("resources.source.search")}
            size="sm"
          />
          <div className="scrollbar-none flex max-h-80 flex-col gap-2 overflow-y-auto">
            {sections.length === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-fg-muted">
                {t("resources.source.noResults")}
              </p>
            ) : (
              sections.map((section) => (
                <div key={section.title}>
                  <p className="px-2 pt-1 pb-1 text-xs font-medium text-fg-subtle">
                    {section.title}
                  </p>
                  {section.options.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      data-option
                      onClick={() => pick(option)}
                      title={option.code ? `${option.label} (${option.code})` : option.label}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors outline-none hover:bg-subtle focus-visible:bg-subtle",
                        option.selected && "bg-subtle",
                      )}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm text-fg">{option.label}</span>
                        {option.code && (
                          <span className="truncate font-mono text-xs text-fg-subtle">
                            {option.code}
                          </span>
                        )}
                      </span>
                      {option.example && (
                        <span className="max-w-[45%] truncate text-xs text-fg-muted">
                          {option.example}
                        </span>
                      )}
                      <IconCheck
                        className={cn(
                          "size-4 shrink-0 text-brand",
                          !option.selected && "invisible",
                        )}
                        aria-hidden
                      />
                    </button>
                  ))}
                </div>
              ))
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
