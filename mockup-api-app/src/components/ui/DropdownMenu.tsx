import { DropdownMenu as MenuPrimitive } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;

export function DropdownMenuContent({
  className,
  sideOffset = 6,
  ...props
}: ComponentProps<typeof MenuPrimitive.Content>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-52 rounded-xl border border-line bg-surface p-1.5 shadow-overlay data-[state=open]:animate-pop-in",
          className,
        )}
        {...props}
      />
    </MenuPrimitive.Portal>
  );
}

interface ItemProps extends ComponentProps<typeof MenuPrimitive.Item> {
  icon?: ReactNode;
  tone?: "default" | "danger";
}

export function DropdownMenuItem({
  icon,
  tone = "default",
  className,
  children,
  ...props
}: ItemProps) {
  return (
    <MenuPrimitive.Item
      className={cn(
        "group/item flex h-9 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm outline-none select-none",
        "data-disabled:pointer-events-none data-disabled:opacity-50",
        tone === "danger"
          ? "text-danger data-highlighted:bg-danger/10"
          : "text-fg data-highlighted:bg-subtle",
        className,
      )}
      {...props}
    >
      {icon && (
        <span
          className={cn(
            "flex size-4 shrink-0 items-center transition-colors",
            tone === "danger" ? "" : "text-fg-subtle group-data-highlighted/item:text-brand",
          )}
        >
          {icon}
        </span>
      )}
      {children}
    </MenuPrimitive.Item>
  );
}

export function DropdownMenuLabel({
  className,
  ...props
}: ComponentProps<typeof MenuPrimitive.Label>) {
  return (
    <MenuPrimitive.Label
      className={cn(
        "px-2.5 pt-1.5 pb-1 font-mono text-[10px] font-medium tracking-[0.14em] text-fg-subtle uppercase",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuSeparator() {
  return <MenuPrimitive.Separator className="-mx-1.5 my-1.5 h-px bg-line" />;
}
