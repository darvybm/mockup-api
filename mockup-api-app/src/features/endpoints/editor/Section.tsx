import type { ReactNode } from "react";

/**
 * One tab of the response panel: an optional toolbar on the right and its content. The title
 * names the tab for assistive technology (the visible name is on the tab itself).
 */
export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="sr-only">{title}</h3>
      {aside && <div className="flex flex-wrap items-center justify-end gap-3">{aside}</div>}
      {children}
    </section>
  );
}
