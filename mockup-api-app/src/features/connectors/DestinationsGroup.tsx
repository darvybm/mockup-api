import type { ComponentType, SVGProps } from "react";

import type { DestinationOwner } from "./api";
import { DestinationList } from "./DestinationList";

/**
 * A settings group whose content is a list of destinations: title and what it is for on the left,
 * the destination cards on the right, laid out like the other settings groups but without a card
 * around the cards.
 */
export function DestinationsGroup({
  id,
  icon: Icon,
  title,
  description,
  projectId,
  owner,
  fields,
  addHint,
}: {
  id: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  description: string;
  projectId: string;
  owner: DestinationOwner;
  fields: string[];
  addHint: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid gap-4 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-10"
    >
      <div className="flex flex-col gap-1.5 md:pt-5">
        <h2 id={`${id}-title`} className="flex items-center gap-2.5 text-[15px] font-semibold">
          <Icon aria-hidden className="size-5 shrink-0 text-fg-muted" />
          {title}
        </h2>
        <p className="text-sm leading-relaxed text-fg-muted">{description}</p>
      </div>
      <div className="min-w-0">
        <DestinationList
          projectId={projectId}
          owner={owner}
          fields={fields}
          addHint={addHint}
          className="lg:grid-cols-2"
        />
      </div>
    </section>
  );
}
