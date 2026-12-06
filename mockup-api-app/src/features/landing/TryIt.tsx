import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { IconArrowRight, IconCheck } from "@/components/icons";
import { cn } from "@/lib/cn";
import { useInView } from "@/lib/use-in-view";
import { useReducedMotion } from "@/lib/use-reduced-motion";

import { METHOD_FILLS } from "./band";
import { inferSchema, publicIdFor, type InferredField } from "./infer-schema";

/** Filled panel on the light page. */
const PANEL = "rounded-3xl bg-surface shadow-card";
const MAX_ROWS = 6;

type Method = "GET" | "POST" | "PATCH" | "DELETE";

interface Example {
  key: "store" | "blog" | "fitness" | "payments";
  resource: string;
  body: Record<string, unknown>;
  endpoints: Array<[Method, string]>;
}

/** The example shown first. */
const STORE: Example = {
  key: "store",
  resource: "products",
  body: { id: 128, name: "Audífonos inalámbricos", price: 59.9, stock: 34, categoryId: 3 },
  endpoints: [
    ["GET", "/products"],
    ["GET", "/products/{id}"],
    ["POST", "/products"],
    ["PATCH", "/products/{id}"],
    ["DELETE", "/products/{id}"],
  ],
};

/** Starting points for each kind of project (sample data, all fictional). */
const EXAMPLES: Example[] = [
  STORE,
  {
    key: "blog",
    resource: "posts",
    body: {
      id: 57,
      title: "Cómo diseñar una API REST",
      slug: "como-disenar-una-api-rest",
      authorId: 4,
      publishedAt: "2026-11-18",
    },
    endpoints: [
      ["GET", "/posts"],
      ["GET", "/posts/{slug}"],
      ["POST", "/posts"],
      ["GET", "/authors/{id}/posts"],
      ["POST", "/posts/{id}/comments"],
    ],
  },
  {
    key: "fitness",
    resource: "workouts",
    body: { id: 311, type: "running", durationMin: 42, calories: 486, date: "2026-12-04" },
    endpoints: [
      ["GET", "/workouts"],
      ["POST", "/workouts"],
      ["GET", "/workouts/{id}"],
      ["DELETE", "/workouts/{id}"],
      ["GET", "/stats/weekly"],
    ],
  },
  {
    key: "payments",
    resource: "payments",
    body: { id: "pay_8Kd2", amount: 149.99, currency: "MXN", status: "approved", customerId: 92 },
    endpoints: [
      ["POST", "/payments"],
      ["GET", "/payments/{id}"],
      ["POST", "/payments/{id}/refund"],
      ["GET", "/customers/{id}/payments"],
      ["PATCH", "/payments/{id}"],
    ],
  },
];

interface GeneratedApi {
  resource: string;
  fields: InferredField[];
  record: Array<[string, unknown]>;
  endpoints: Array<[Method, string]>;
  publicId: string;
}

/** The API MockupAPI would create for an example: fields inferred from its sample body. */
function generate(example: Example): GeneratedApi {
  const text = JSON.stringify(example.body);
  const result = inferSchema(text);
  return {
    resource: example.resource,
    fields: result.ok ? result.fields : [],
    record: Object.entries(example.body),
    endpoints: example.endpoints,
    publicId: publicIdFor(`${example.resource}:${text}`),
  };
}

/** Generation steps: schema, sample data, endpoints, ready. */
const PHASE_DELAYS_MS = [500, 1100, 1900];
const READY = 3;

/** Plays the generation steps each time `key` changes, once `active`. */
function useGeneration(key: string, active: boolean): number {
  const reducedMotion = useReducedMotion();
  const [state, setState] = useState({ key, phase: 0 });

  // A new choice restarts the sequence (state adjusted while rendering, not in an effect).
  if (state.key !== key) {
    setState({ key, phase: 0 });
  }

  useEffect(() => {
    if (!active || reducedMotion) {
      return undefined;
    }
    const timers = PHASE_DELAYS_MS.map((delay, index) =>
      // Ignores timers of a previous choice that fire late.
      setTimeout(
        () => setState((current) => (current.key === key ? { key, phase: index + 1 } : current)),
        delay,
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [active, key, reducedMotion]);

  return reducedMotion ? READY : state.phase;
}

/** Interactive demo: pick a kind of project and watch the API MockupAPI would create for it. */
export function TryIt() {
  const { t } = useTranslation();
  const { ref, inView } = useInView<HTMLDivElement>(0.3);
  const [choice, setChoice] = useState<Example>(STORE);
  const api = useMemo(() => generate(choice), [choice]);
  const phase = useGeneration(choice.key, inView);
  const steps = [
    t("landing.tryIt.steps.schema"),
    t("landing.tryIt.steps.data"),
    t("landing.tryIt.steps.endpoints"),
  ];

  return (
    <div ref={ref} className="relative">
      <TryItDecor />

      <div className="relative grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
        <div className="flex flex-col gap-6">
          <h2 className="text-[clamp(32px,3.6vw,48px)] leading-[1.08] font-bold tracking-[-0.04em] text-balance">
            {t("landing.tryIt.title")}
          </h2>
          <p className="text-[17px] leading-relaxed text-fg-muted">
            {t("landing.tryIt.description")}
          </p>

          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">{t("landing.tryIt.title")}</legend>
            {EXAMPLES.map((item) => (
              <label
                key={item.key}
                className={cn(
                  "cursor-pointer rounded-full px-4 py-2 text-sm font-medium transition-colors duration-200",
                  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                  item.key === choice.key
                    ? "bg-brand text-brand-fg"
                    : "bg-surface text-fg-muted shadow-card hover:text-fg",
                )}
              >
                <input
                  type="radio"
                  name="try-it-project"
                  value={item.key}
                  checked={item.key === choice.key}
                  onChange={() => setChoice(item)}
                  className="sr-only"
                />
                {t(`landing.tryIt.options.${item.key}`)}
              </label>
            ))}
          </fieldset>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              to="/app"
              className="group inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
            >
              {t("landing.tryIt.cta")}
              <IconArrowRight
                aria-hidden
                className="size-[18px] transition-transform duration-150 group-hover:translate-x-1"
              />
            </Link>
            <span className="text-sm text-fg-subtle">{t("landing.tryIt.ctaHint")}</span>
          </div>
        </div>

        <GeneratedPreview key={choice.key} api={api} phase={phase} steps={steps} />
      </div>
    </div>
  );
}

/** The generated API, revealed step by step. */
function GeneratedPreview({
  api,
  phase,
  steps,
}: {
  api: GeneratedApi;
  phase: number;
  steps: string[];
}) {
  const { t } = useTranslation();
  const hiddenFields = api.fields.length - MAX_ROWS;

  return (
    <div aria-live="polite" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        {steps.map((label, index) => {
          const done = phase > index;
          return (
            <span
              key={label}
              className={cn(
                "inline-flex items-center gap-1.5 transition-colors duration-300",
                done ? "text-fg" : "text-fg-subtle",
              )}
            >
              <span
                className={cn(
                  "grid size-4 place-items-center rounded-full transition-colors duration-300",
                  done ? "bg-success text-surface" : "bg-subtle",
                )}
              >
                {done ? (
                  <IconCheck className="size-3" aria-hidden />
                ) : (
                  phase === index && (
                    <span className="size-1.5 animate-blink rounded-full bg-brand" />
                  )
                )}
              </span>
              {label}
            </span>
          );
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className={cn(PANEL, "flex flex-col gap-2 p-4")}>
          <span className="truncate font-mono text-sm font-semibold">/{api.resource}</span>
          {api.fields.slice(0, MAX_ROWS).map((field, index) => (
            <span
              key={field.name}
              className="flex animate-row-in items-center justify-between gap-4 rounded-lg bg-subtle px-3 py-1.5 font-mono text-xs"
              style={{ animationDelay: `${index * 90}ms` }}
            >
              <span className="truncate">{field.name}</span>
              <span className="shrink-0 text-brand-text">
                {field.references ? `→ ${field.references}` : field.type}
              </span>
            </span>
          ))}
          {hiddenFields > 0 && (
            <span className="px-3 font-mono text-xs text-fg-subtle">
              {t("landing.tryIt.moreFields", { count: hiddenFields })}
            </span>
          )}
        </div>

        {/* Always dark, like a code editor; data-theme keeps the syntax colors readable on it. */}
        <div
          data-theme="dark"
          className="relative min-h-[170px] rounded-3xl bg-[#0E1116] p-4 font-mono text-xs leading-relaxed text-fg shadow-card"
        >
          {phase >= 1 ? (
            <div className="animate-pop-in">
              <div>{"{"}</div>
              {api.record.slice(0, MAX_ROWS).map(([key, value], index, shown) => (
                <div key={key} className="truncate pl-4">
                  <span className="text-method-post">"{key}"</span>:{" "}
                  <span
                    className={typeof value === "string" ? "text-method-get" : "text-method-put"}
                  >
                    {JSON.stringify(value)}
                  </span>
                  {index < shown.length - 1 && ","}
                </div>
              ))}
              <div>{"}"}</div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 pt-1">
              {[70, 90, 55, 80].map((width) => (
                <span
                  key={width}
                  className="h-2.5 animate-pulse rounded-full bg-[#1F242C]"
                  style={{ width: `${width}%` }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={cn(PANEL, "flex min-h-[156px] flex-col gap-1.5 p-4 font-mono text-xs")}>
        {phase >= 2
          ? api.endpoints.map(([method, path], index) => (
              <div
                key={`${method}-${path}`}
                className="flex animate-row-in items-center gap-3"
                style={{ animationDelay: `${index * 110}ms` }}
              >
                <span
                  className={cn(
                    "w-16 rounded px-1.5 py-0.5 text-center font-semibold",
                    METHOD_FILLS[method],
                  )}
                >
                  {method}
                </span>
                <span className="truncate text-fg">{path}</span>
              </div>
            ))
          : [45, 60, 38, 66, 52].map((width) => (
              <div key={width} className="flex items-center gap-3 py-0.5">
                <span className="h-4 w-16 animate-pulse rounded bg-subtle" />
                <span
                  className="h-2.5 animate-pulse rounded-full bg-subtle"
                  style={{ width: `${width}%` }}
                />
              </div>
            ))}
      </div>

      <div
        className={cn(
          "flex items-center justify-between gap-3 rounded-xl px-4 py-3 font-mono text-xs transition-colors duration-500",
          phase >= READY ? "bg-success/12 text-fg" : "bg-subtle text-fg-subtle",
        )}
      >
        <span className="truncate">
          http://localhost:8080/m/
          <span className="text-brand-text">{api.publicId}</span>
        </span>
        <span
          className={cn("shrink-0 font-sans font-semibold", phase >= READY ? "text-success" : "")}
        >
          {phase >= READY ? t("landing.tryIt.ready") : t("landing.tryIt.generating")}
        </span>
      </div>
    </div>
  );
}

/** Background of the section: a warm glow behind the result, fading dots and the brand stroke. */
function TryItDecor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 -inset-y-16">
      <div className="absolute top-0 -right-24 h-[620px] w-[820px] rounded-full bg-[radial-gradient(closest-side,var(--color-glow),transparent)]" />
      <div className="absolute inset-y-0 right-0 w-full bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_55%_60%_at_75%_45%,#000_20%,transparent_75%)] bg-size-[18px_18px] lg:w-[70%]" />
      <svg
        viewBox="0 0 600 220"
        fill="none"
        className="absolute -bottom-4 -left-10 hidden w-[600px] text-brand/30 lg:block"
      >
        <g fill="currentColor">
          <circle cx="24" cy="196" r="7" />
          <circle cx="50" cy="184" r="7" />
          <circle cx="76" cy="172" r="7" />
        </g>
        <path
          d="M100 160C180 120 220 200 310 186C390 174 450 160 515 150"
          stroke="currentColor"
          strokeWidth={18}
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
