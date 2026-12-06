import { Popover } from "radix-ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { Logo } from "@/components/brand/Logo";
import { IconArrowRight, IconClose, IconMenu } from "@/components/icons";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { cn } from "@/lib/cn";
import { DOCS_URL } from "@/lib/links";

import { FrameLines } from "./FrameLines";

const NAV_LINKS = [
  { labelKey: "landing.nav.howItWorks", href: "#como-funciona" },
  { labelKey: "landing.nav.features", href: "#funciones" },
  { labelKey: "landing.nav.docs", href: DOCS_URL, external: true },
] as const;

function NavLinks({
  onNavigate,
  vertical = false,
}: {
  onNavigate?: () => void;
  vertical?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <ul className={cn("flex text-sm", vertical ? "flex-col gap-1" : "items-center gap-1")}>
      {NAV_LINKS.map((link) => (
        <li key={link.href}>
          <a
            href={link.href}
            onClick={onNavigate}
            {...("external" in link ? { target: "_blank", rel: "noreferrer" } : {})}
            className={cn(
              "block rounded-full px-3.5 py-2 text-fg-muted transition-colors hover:bg-subtle hover:text-fg",
              vertical && "rounded-lg px-3 py-2.5 text-base",
            )}
          >
            {t(link.labelKey)}
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * Flat brand pill; the arrow nudges forward on hover. Callers set the display (`inline-flex`, `hidden sm:inline-flex`...), so it can be shown only
 * at some screen sizes.
 */
function SignInButton({ className, onClick }: { className: string; onClick?: () => void }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/login"
      onClick={onClick}
      className={cn(
        "group h-9 items-center gap-1.5 rounded-full bg-brand pr-3 pl-4 text-sm font-semibold text-brand-fg",
        "transition-colors duration-150 hover:bg-brand-hover",
        className,
      )}
    >
      {t("landing.signIn")}
      <IconArrowRight
        aria-hidden
        className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
      />
    </Link>
  );
}

/**
 * Classic header: a full-width bar with a bottom rule, its content aligned to the page frame.
 */
export function LandingHeader() {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="relative z-40 border-b border-line">
      <FrameLines />
      <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <Popover.Anchor asChild>
          <header className="relative mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-4 py-4 sm:px-14">
            <Link to="/" aria-label="MockupAPI" className="flex shrink-0">
              <Logo className="h-6 sm:h-[26px]" />
            </Link>

            <nav aria-label={t("landing.nav.label")} className="hidden md:block">
              <NavLinks />
            </nav>

            <div className="flex items-center gap-1.5">
              <ThemeToggle />
              <SignInButton className="hidden sm:inline-flex" />
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label={menuOpen ? t("common.close") : t("common.openMenu")}
                  className="grid size-9 place-items-center rounded-full text-fg-muted transition-colors hover:bg-subtle hover:text-fg md:hidden"
                >
                  {menuOpen ? <IconClose className="size-5" /> : <IconMenu className="size-5" />}
                </button>
              </Popover.Trigger>
            </div>
          </header>
        </Popover.Anchor>

        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={8}
            className="z-50 w-[calc(100vw-1.5rem)] max-w-sm rounded-2xl border border-line bg-surface/95 p-3 shadow-overlay backdrop-blur-xl data-[state=open]:animate-pop-in md:hidden"
          >
            <nav aria-label={t("landing.nav.label")}>
              <NavLinks vertical onNavigate={() => setMenuOpen(false)} />
            </nav>
            <SignInButton
              className="mt-3 flex h-11 w-full justify-center sm:hidden"
              onClick={() => setMenuOpen(false)}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
