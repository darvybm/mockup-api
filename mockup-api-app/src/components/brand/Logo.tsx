import logoOnDarkUrl from "@/assets/brand/logo-dark-bg.svg";
import logoUrl from "@/assets/brand/logo.svg";
import { cn } from "@/lib/cn";

/** Full logo, switching to the version for dark backgrounds with the color scheme. */
export function Logo({ className }: { className?: string }) {
  return (
    <>
      <img src={logoUrl} alt="MockupAPI" className={cn("w-auto dark:hidden", className)} />
      <img
        src={logoOnDarkUrl}
        alt="MockupAPI"
        className={cn("hidden w-auto dark:block", className)}
      />
    </>
  );
}
