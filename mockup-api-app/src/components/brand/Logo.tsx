import logoAccentOnDarkUrl from "@/assets/brand/logo-accent-dark-bg.svg";
import logoAccentUrl from "@/assets/brand/logo-accent.svg";
import logoOnDarkUrl from "@/assets/brand/logo-dark-bg.svg";
import logoUrl from "@/assets/brand/logo.svg";
import { cn } from "@/lib/cn";

interface LogoProps {
  className?: string;
  /** Paints the mark (isotype) in the brand accent; the wordmark keeps its colors. */
  accent?: boolean;
}

/** Full logo, switching to the version for dark backgrounds with the color scheme. */
export function Logo({ className, accent = false }: LogoProps) {
  return (
    <>
      <img
        src={accent ? logoAccentUrl : logoUrl}
        alt="MockupAPI"
        className={cn("w-auto dark:hidden", className)}
      />
      <img
        src={accent ? logoAccentOnDarkUrl : logoOnDarkUrl}
        alt="MockupAPI"
        className={cn("hidden w-auto dark:block", className)}
      />
    </>
  );
}
