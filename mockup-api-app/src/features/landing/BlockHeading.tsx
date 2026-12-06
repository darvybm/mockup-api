import type { ReactNode } from "react";
import { Link } from "react-router";

import { IconArrowRight } from "@/components/icons";

import { InDevelopment } from "./InDevelopment";

export interface SellingPoint {
  title: string;
  text: string;
}

interface BlockHeadingProps {
  label: string;
  title: ReactNode;
  highlight: string;
  description: string;
  points?: SellingPoint[];
  inDevelopment?: boolean;
  /** A call to action below the points. */
  action?: { label: string; to: string };
}

/**
 * Heading of a highlighted feature block: a mono label with the brand's three dots, a two-tone
 * headline (statement in full colour, promise in grey), the description and compact selling
 * points as pills (their full sentence shows on hover and is read by screen readers) and an
 * optional call to action.
 */
export function BlockHeading({
  label,
  title,
  highlight,
  description,
  points,
  inDevelopment = false,
  action,
}: BlockHeadingProps) {
  return (
    <div className="flex flex-col gap-4 px-1">
      <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
        <span aria-hidden className="inline-flex gap-0.75">
          <span className="size-1 rounded-full bg-brand" />
          <span className="size-1 rounded-full bg-brand/70" />
          <span className="size-1 rounded-full bg-brand/40" />
        </span>
        {label}
        {inDevelopment && <InDevelopment />}
      </span>
      <h3 className="max-w-md text-[26px] leading-[1.2] font-semibold tracking-tight sm:text-[28px]">
        {title} <span className="font-medium text-fg-subtle">{highlight}</span>
      </h3>
      <p className="max-w-md text-[15px] leading-relaxed text-fg-muted">{description}</p>
      {points && (
        <ul className="mt-1 flex max-w-md flex-wrap gap-2">
          {points.map((point) => (
            <li
              key={point.title}
              title={point.text}
              className="rounded-full border border-[rgb(115_115_115/0.4)] px-3 py-1 text-[13px] text-fg-muted transition-colors duration-200 hover:border-brand hover:text-fg"
            >
              {point.title}
              <span className="sr-only">: {point.text}</span>
            </li>
          ))}
        </ul>
      )}
      {action && (
        <Link
          to={action.to}
          className="group mt-2 inline-flex h-11 items-center gap-2 self-start rounded-full bg-brand px-5 text-sm font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
        >
          {action.label}
          <IconArrowRight
            aria-hidden
            className="size-4 transition-transform duration-150 group-hover:translate-x-1"
          />
        </Link>
      )}
    </div>
  );
}
