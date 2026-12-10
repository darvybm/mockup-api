import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { IconArrowRight } from "@/components/icons";
import { CopyButton } from "@/components/ui/CopyButton";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/relative-time";
import { useInView } from "@/lib/use-in-view";

import { mockBaseUrl, useEndpointMethods, type EndpointSummary, type ProjectSummary } from "./api";
import { iconKeyFor, METHOD_TEXT, PROJECT_ICONS, tintFor } from "./project-visuals";

const METHODS: Array<EndpointSummary["method"]> = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/** Soft method tones, so the bar sits quietly next to the project's own color. */
const METHOD_SOFT: Record<EndpointSummary["method"], string> = {
  GET: "bg-method-get/35",
  POST: "bg-method-post/35",
  PUT: "bg-method-put/40",
  PATCH: "bg-method-patch/35",
  DELETE: "bg-method-delete/35",
};

/**
 * A project in the list view, as a folder lying on its side: the colored tab with its icon on
 * the left, then the name and description, how its endpoints split by method, the mock URL and
 * the endpoint count. The whole row opens the project; the copy button stays usable.
 */
export function ProjectRow({ project }: { project: ProjectSummary }) {
  const { t, i18n } = useTranslation();
  const { ref, inView } = useInView<HTMLElement>(0.1);
  const methods = useEndpointMethods(project.id, inView && project.endpointCount > 0);
  const counts = METHODS.flatMap((method) => {
    const count = methods.data?.get(method) ?? 0;
    return count > 0 ? [{ method, count }] : [];
  });
  const tint = tintFor(project);
  const ProjectIcon = PROJECT_ICONS[iconKeyFor(project)];

  return (
    <article
      ref={ref}
      className="group relative flex overflow-hidden rounded-2xl bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.05),0_10px_28px_-12px_rgb(0_0_0/0.14)] transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgb(0_0_0/0.05),0_18px_40px_-12px_rgb(0_0_0/0.2)] dark:shadow-card dark:hover:shadow-card-hover"
    >
      {/* The folder tab, lying on its side. */}
      <span
        aria-hidden
        className={cn("flex w-14 shrink-0 items-center justify-center", tint.folder, tint.text)}
      >
        <ProjectIcon className="size-5" />
      </span>

      <div className="grid min-w-0 flex-1 items-center gap-x-6 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="truncate font-semibold tracking-tight">
            <Link
              to={`/app/projects/${project.id}`}
              className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand"
            >
              {project.name}
            </Link>
          </h2>
          <p
            className={cn(
              "truncate text-sm",
              project.description ? "text-fg-muted" : "text-fg-subtle italic",
            )}
          >
            {project.description ?? t("projects.noDescription")}
          </p>
        </div>

        {/* How the endpoints split by method: a soft segmented bar and the counts. */}
        <div className="hidden min-w-0 flex-col gap-2 md:flex">
          {project.endpointCount === 0 ? (
            <span className="font-mono text-[11px] text-fg-subtle">
              {t("projects.noEndpoints")}
            </span>
          ) : counts.length > 0 ? (
            <>
              <span className="flex h-2 gap-0.5">
                {counts.map(({ method, count }) => (
                  <span
                    key={method}
                    className={cn("rounded-full", METHOD_SOFT[method])}
                    style={{ flexGrow: count }}
                  />
                ))}
              </span>
              <span className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-fg-muted">
                {counts.map(({ method, count }) => (
                  <span key={method} className="flex items-center gap-1">
                    <span className={cn("font-semibold", METHOD_TEXT[method])}>{method}</span>
                    <span className="text-fg">{count}</span>
                  </span>
                ))}
              </span>
            </>
          ) : (
            <span className="h-2 animate-pulse rounded-full bg-subtle" />
          )}
        </div>

        <div className="flex items-center gap-5 text-xs">
          <span className="relative z-10 flex min-w-0 items-center gap-1 font-mono text-fg-muted">
            <span className="truncate">
              /m/<span className="text-brand-text">{project.publicId}</span>
            </span>
            <CopyButton
              value={mockBaseUrl(project.publicId)}
              label={t("nav.copyMockUrl")}
              className="size-6 shrink-0"
            />
          </span>
          <span className="hidden w-24 flex-col text-right lg:flex">
            <span className="text-fg-muted">
              {t("projects.endpoints", { count: project.endpointCount })}
            </span>
            <span className="text-fg-subtle">{relativeTime(project.updatedAt, i18n.language)}</span>
          </span>
          <IconArrowRight
            aria-hidden
            className="size-4 shrink-0 text-fg-subtle transition-[transform,color] duration-200 group-hover:translate-x-1 group-hover:text-brand"
          />
        </div>
      </div>
    </article>
  );
}
