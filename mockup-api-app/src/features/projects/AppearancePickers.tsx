import { Popover } from "radix-ui";
import { useState, type ComponentType, type SVGProps } from "react";
import { useTranslation } from "react-i18next";

import { IconChevronDown } from "@/components/icons";
import { ICON_CATEGORIES, ICON_KEYS, ICONS, type IconKey } from "@/components/icons/catalog";
import { SearchInput } from "@/components/ui/SearchInput";
import { cn } from "@/lib/cn";

import { PROJECT_COLORS, tintFor, type ProjectColor } from "./project-visuals";

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

/** The palette as a row of swatches; projects and resources pick their color with it. */
export function ColorPicker({
  value,
  onChange,
  name,
}: {
  value: ProjectColor;
  onChange: (color: ProjectColor) => void;
  /** Radio group name, unique in the page. */
  name: string;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t("projects.create.color")}</legend>
      <div className="grid grid-cols-6 gap-2">
        {PROJECT_COLORS.map((option) => {
          const selected = option === value;
          return (
            <label
              key={option}
              title={t(`projects.colors.${option}`)}
              className={cn(
                "h-8 rounded-lg transition-transform duration-200 hover:-translate-y-0.5",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                selected && "ring-2 ring-fg ring-offset-2 ring-offset-surface",
                tintFor({ name: "", color: option }).folder,
              )}
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={selected}
                onChange={() => onChange(option)}
                className="sr-only"
              />
              <span className="sr-only">{t(`projects.colors.${option}`)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * The whole icon catalog: a search over names and categories, and the icons grouped by category in
 * a list with its own scroll. Every icon is a radio of one group, so arrows move between them.
 */
function IconCatalog({
  value,
  onSelect,
  name,
  selectedClass,
}: {
  value: IconKey;
  onSelect: (icon: IconKey) => void;
  /** Radio group name, unique in the page. */
  name: string;
  /** How the chosen icon looks, such as the project's tint. */
  selectedClass: string;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const term = normalize(query.trim());
  const sections = ICON_CATEGORIES.map((category) => {
    const title = t(`icons.categories.${category.key}`);
    return {
      key: category.key,
      title,
      icons: category.icons.filter((icon: IconKey) =>
        normalize(`${t(`icons.items.${icon}`)} ${icon} ${title}`).includes(term),
      ),
    };
  }).filter((section) => section.icons.length > 0);

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <SearchInput value={query} onChange={setQuery} label={t("icons.search")} size="sm" />
      <fieldset className="-mx-1 scrollbar-none flex max-h-72 flex-col gap-3 overflow-y-auto px-1 pb-1">
        <legend className="sr-only">{t("projects.create.icon")}</legend>
        {sections.length === 0 ? (
          <p className="px-1 py-6 text-center text-sm text-fg-muted">{t("icons.noResults")}</p>
        ) : (
          sections.map((section) => (
            <div key={section.key} className="flex flex-col gap-1">
              <p className="sticky top-0 z-10 bg-surface py-1 text-xs font-medium text-fg-subtle">
                {section.title}
              </p>
              <div className="grid grid-cols-8 gap-1">
                {section.icons.map((option: IconKey) => {
                  const Icon = ICONS[option];
                  const label = t(`icons.items.${option}`);
                  const selected = option === value;
                  return (
                    <label
                      key={option}
                      title={label}
                      className={cn(
                        "grid size-9 cursor-pointer place-items-center rounded-lg transition-colors",
                        "has-focus-visible:outline-2 has-focus-visible:outline-brand",
                        selected ? selectedClass : "text-fg-muted hover:bg-subtle hover:text-fg",
                      )}
                    >
                      <input
                        type="radio"
                        name={name}
                        value={option}
                        checked={selected}
                        onChange={() => onSelect(option)}
                        // Picking the icon already chosen changes nothing, but still closes.
                        onClick={selected ? () => onSelect(option) : undefined}
                        className="sr-only"
                      />
                      <Icon className="size-5" aria-hidden />
                      <span className="sr-only">{label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </fieldset>
    </div>
  );
}

/**
 * An icon: a button with the current one that opens the catalog, tinted with the chosen color.
 */
export function IconPicker({
  value,
  color,
  onChange,
  name,
}: {
  value: IconKey;
  /** Tints the icon; without it the icon stays neutral. */
  color?: ProjectColor;
  onChange: (icon: IconKey) => void;
  /** Radio group name, unique in the page. */
  name: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const tint = color ? tintFor({ name: "", color }) : { folder: "bg-subtle", text: "text-fg" };
  const Current: IconComponent = ICONS[value];

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={t("projects.create.pickIcon")}
        title={t(`icons.items.${value}`)}
        className="flex h-9 items-center gap-2 rounded-lg border border-line pr-2 pl-1 text-sm text-fg-muted transition-colors hover:border-line-strong data-[state=open]:border-brand"
      >
        <span className={cn("grid size-7 place-items-center rounded-md", tint.folder, tint.text)}>
          <Current className="size-4" aria-hidden />
        </span>
        <IconChevronDown className="size-4" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 w-[22rem] rounded-xl border border-line bg-surface p-2 shadow-overlay data-[state=open]:animate-pop-in"
        >
          <IconCatalog
            value={value}
            name={name}
            selectedClass={cn(tint.folder, tint.text)}
            onSelect={(icon) => {
              onChange(icon);
              setOpen(false);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** One icon as a square radio button. */
function IconOption({
  value,
  name,
  selected,
  onSelect,
}: {
  value: IconKey;
  name: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const Icon = ICONS[value];
  const label = t(`icons.items.${value}`);
  return (
    <label
      title={label}
      className={cn(
        "grid size-10 cursor-pointer place-items-center rounded-xl border transition-colors",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
        selected
          ? "border-fg bg-subtle text-fg"
          : "border-line text-fg-muted hover:border-line-strong hover:text-fg",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={selected}
        onChange={onSelect}
        className="sr-only"
      />
      <Icon className="size-5" aria-hidden />
      <span className="sr-only">{label}</span>
    </label>
  );
}

/**
 * An icon picked in place: the most common ones in a row, and a button that unfolds the whole
 * catalog below them. An icon chosen from the catalog joins the row.
 */
export function IconChoice({
  value,
  common,
  onChange,
  name,
}: {
  value: IconKey;
  /** The icons always shown, in order. */
  common: readonly IconKey[];
  onChange: (icon: IconKey) => void;
  /** Radio group name, unique in the page. */
  name: string;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const row = common.includes(value) ? common : [...common, value];

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t("projects.create.icon")}</legend>
      <div className="flex flex-wrap gap-1.5">
        {row.map((option) => (
          <IconOption
            key={option}
            value={option}
            name={name}
            selected={option === value}
            onSelect={() => onChange(option)}
          />
        ))}
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={expanded}
          className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
        >
          {expanded
            ? t("projects.create.fewerIcons")
            : t("projects.create.moreIcons", { count: ICON_KEYS.length - row.length })}
          <IconChevronDown
            className={cn("size-4 transition-transform", expanded && "rotate-180")}
            aria-hidden
          />
        </button>
      </div>

      {expanded && (
        <div className="rounded-xl border border-line p-2">
          <IconCatalog
            value={value}
            name={`${name}-catalog`}
            selectedClass="bg-subtle text-fg ring-1 ring-fg"
            onSelect={(icon) => {
              onChange(icon);
              setExpanded(false);
            }}
          />
        </div>
      )}
    </fieldset>
  );
}
