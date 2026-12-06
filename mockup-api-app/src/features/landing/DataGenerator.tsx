import { useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/cn";
import { useInView } from "@/lib/use-in-view";
import { useTicker } from "@/lib/use-ticker";

import { BlockHeading } from "./BlockHeading";
import { ScrambleText } from "./ScrambleText";

type Field = "firstName" | "lastName" | "email" | "phone" | "city" | "createdAt" | "updatedAt";

interface Sample {
  locale: string;
  values: Record<Field, string>;
}

/** One fictional record per locale, as the generator would produce it. */
const FIRST_SAMPLE: Sample = {
  locale: "es-MX",
  values: {
    firstName: "Lucía",
    lastName: "Méndez",
    email: "lucia.mendez@correo.mx",
    phone: "+52 55 1842 7731",
    city: "Guadalajara",
    createdAt: "2026-03-10",
    updatedAt: "2026-06-02",
  },
};

const SAMPLES: Sample[] = [
  FIRST_SAMPLE,
  {
    locale: "es-ES",
    values: {
      firstName: "Javier",
      lastName: "Ortega",
      email: "javier.ortega@correo.es",
      phone: "+34 612 48 93 07",
      city: "Valencia",
      createdAt: "2025-11-21",
      updatedAt: "2026-02-14",
    },
  },
  {
    locale: "es-AR",
    values: {
      firstName: "Camila",
      lastName: "Rossi",
      email: "camila.rossi@correo.com.ar",
      phone: "+54 11 4382-1907",
      city: "Córdoba",
      createdAt: "2026-01-08",
      updatedAt: "2026-04-19",
    },
  },
];

/** Which other field each value follows, written as a code comment next to it. */
const LINKS: Partial<Record<Field, string>> = {
  email: "// ← firstName + lastName",
  phone: "// ← locale",
  updatedAt: "// > createdAt",
};

const FIELDS: Field[] = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "city",
  "createdAt",
  "updatedAt",
];

/**
 * A generated record set straight on the band, like code in a quiet editor: faint line numbers,
 * grey keys, bright values that decode into the next locale, and relations as comments.
 */
function GeneratorVisual() {
  const { ref, inView } = useInView<HTMLDivElement>(0.35);
  const [index, setIndex] = useState(0);
  useTicker(inView, 3200, () => setIndex((current) => (current + 1) % SAMPLES.length));
  const sample = SAMPLES[index] ?? FIRST_SAMPLE;
  const lines = FIELDS.length + 2;

  return (
    <div ref={ref} aria-hidden className="relative font-mono">
      <div className="pointer-events-none absolute -inset-10 rounded-full bg-[radial-gradient(closest-side,rgb(240_129_79/0.07),transparent)]" />
      <div className="pointer-events-none absolute -inset-x-8 -inset-y-12 bg-[radial-gradient(rgb(255_255_255/0.14)_1.2px,transparent_1.2px)] mask-[radial-gradient(ellipse_at_center,#000_25%,transparent_72%)] bg-size-[18px_18px]" />

      <div className="relative mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        {SAMPLES.map((option, optionIndex) => (
          <span
            key={option.locale}
            className={cn(
              "relative pb-1.5 transition-colors duration-300",
              optionIndex === index ? "text-fg" : "text-fg-subtle",
            )}
          >
            {option.locale}
            <span
              className={cn(
                "absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-brand transition-transform duration-500",
                optionIndex === index ? "scale-x-100" : "scale-x-0",
              )}
            />
          </span>
        ))}
        <span className="ml-auto text-fg-subtle/70">{"// seed: 2026"}</span>
      </div>

      <div className="relative grid grid-cols-[auto_1fr] gap-x-5 text-[13px] leading-8 sm:text-[15px]">
        <div className="text-right text-fg-subtle/40 select-none">
          {Array.from({ length: lines }, (_, line) => (
            <div key={line}>{line + 1}</div>
          ))}
        </div>
        <div className="min-w-0">
          <div className="text-fg-subtle">{"{"}</div>
          {FIELDS.map((field, fieldIndex) => (
            <div
              key={field}
              className={cn(
                "flex items-baseline gap-4 pl-5",
                inView ? "animate-row-in" : "opacity-0",
              )}
              style={{ animationDelay: `${fieldIndex * 70}ms` }}
            >
              <span className="min-w-0 truncate whitespace-pre">
                <span className="text-fg-subtle">{field}: </span>
                <ScrambleText
                  value={`"${sample.values[field]}"`}
                  delayMs={fieldIndex * 90}
                  className="rounded-md bg-[#2C323C] px-2 py-1 text-fg"
                />
                <span className="text-fg-subtle">{fieldIndex < FIELDS.length - 1 ? "," : ""}</span>
              </span>
              {LINKS[field] && (
                <span className="ml-auto hidden shrink-0 text-xs text-brand-text/80 lg:inline">
                  {LINKS[field]}
                </span>
              )}
            </div>
          ))}
          <div className="text-fg-subtle">{"}"}</div>
        </div>
      </div>
    </div>
  );
}

/** Highlighted block for the realistic data generator. */
export function DataGenerator() {
  const { t } = useTranslation();
  const points = (["locales", "coherent", "seed"] as const).map((key) => ({
    title: t(`landing.generator.points.${key}Title`),
    text: t(`landing.generator.points.${key}`),
  }));

  return (
    <div
      id="generador"
      className="grid scroll-mt-28 items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14"
    >
      <BlockHeading
        label={t("landing.generator.label")}
        title={
          <>
            {t("landing.generator.title")}{" "}
            <span className="text-brand">{t("landing.generator.titleAccent")}</span>.
          </>
        }
        highlight={t("landing.generator.titleHighlight")}
        description={t("landing.generator.description")}
        points={points}
        inDevelopment
      />

      <GeneratorVisual />
    </div>
  );
}
