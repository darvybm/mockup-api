import { Select as SelectPrimitive } from "radix-ui";

import type { ReactNode } from "react";

import { IconCheck, IconChevronDown, IconSelector } from "@/components/icons";
import { cn } from "@/lib/cn";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<SelectOption<T>>;
  id?: string;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string | undefined;
  "aria-label"?: string;
  /** "lg" matches the 44px controls of page toolbars; "sm" the 36px ones of compact toolbars. */
  size?: "sm" | "md" | "lg";
  /** "ghost" is a light text button (no box), for toolbars; "field" is the form control. */
  variant?: "field" | "ghost";
  /** Shown before the value, such as a sort icon. */
  leadingIcon?: ReactNode;
}

export function Select<T extends string>({
  value,
  onValueChange,
  options,
  className,
  size = "md",
  variant = "field",
  leadingIcon,
  ...triggerProps
}: SelectProps<T>) {
  return (
    <SelectPrimitive.Root
      value={value}
      onValueChange={(next) => {
        const option = options.find((candidate) => candidate.value === next);
        if (option) {
          onValueChange(option.value);
        }
      }}
    >
      <SelectPrimitive.Trigger
        className={cn(
          variant === "ghost"
            ? "inline-flex items-center gap-2 rounded-xl px-3 whitespace-nowrap text-fg-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-brand data-[state=open]:bg-subtle data-[state=open]:text-fg"
            : cn(
                "inline-flex w-full items-center justify-between gap-2 border border-line bg-surface px-3 text-fg",
                "transition-colors hover:border-line-strong focus-visible:border-brand focus-visible:outline-none",
                "disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger",
              ),
          size === "lg"
            ? "h-11 rounded-xl text-[15px]"
            : size === "sm"
              ? "h-9 rounded-lg text-sm"
              : "h-10 rounded-md text-sm",
          className,
        )}
        {...triggerProps}
      >
        {leadingIcon}
        <span className="min-w-0 flex-1 truncate text-left">
          <SelectPrimitive.Value />
        </span>
        <SelectPrimitive.Icon>
          {variant === "ghost" ? (
            <IconChevronDown className="size-4" />
          ) : (
            <IconSelector className="size-4 text-fg-subtle" />
          )}
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-overlay data-[state=open]:animate-pop-in"
        >
          <SelectPrimitive.Viewport>
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value}
                className="flex h-9 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm text-fg outline-none select-none data-highlighted:bg-subtle data-[state=checked]:font-medium"
              >
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="ml-auto text-brand">
                  <IconCheck className="size-4" aria-hidden />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
