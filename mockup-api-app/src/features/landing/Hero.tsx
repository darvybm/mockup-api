import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { IconArrowRight, IconGithub } from "@/components/icons";
import { GITHUB_URL } from "@/lib/links";

import { BackgroundStroke, DrawnArrow } from "./DrawnArrow";
import { FrameLines } from "./FrameLines";
import { HeroPreview } from "./HeroPreview";

/** Headline features, each linking to the section that explains it. */
const HIGHLIGHTS = [
  { key: "endpoints", href: "#endpoints", inDevelopment: false },
  { key: "scenarios", href: "#funciones", inDevelopment: false },
  { key: "data", href: "#generador", inDevelopment: true },
  { key: "streaming", href: "#streaming", inDevelopment: true },
] as const;

/** Chunky buttons with a solid bottom shadow that presses down on hover, as in the design. */
const pressable =
  "group inline-flex h-[50px] items-center gap-2.5 rounded-[14px] border-[1.5px] text-[15px] font-semibold transition-[transform,box-shadow] duration-150 hover:translate-y-0.5";

export function Hero() {
  const { t } = useTranslation();

  return (
    <section className="relative overflow-hidden bg-[linear-gradient(180deg,var(--color-canvas)_0%,var(--color-canvas)_45%,var(--color-warm)_100%)]">
      <div
        aria-hidden
        className="pointer-events-none absolute top-20 -right-30 h-[620px] w-[820px] rounded-full bg-[radial-gradient(closest-side,var(--color-glow),transparent)]"
      />
      <FrameLines />
      {/* Same frame as every landing section: the page guide lines run along its padding. */}
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="relative flex flex-col gap-14 pt-14 pb-14 sm:px-8 sm:pb-20 lg:min-h-[620px] lg:flex-row lg:items-center lg:gap-10 lg:pt-[72px] lg:pb-24">
          <BackgroundStroke />

          <div className="relative z-10 flex min-w-0 flex-col gap-6 lg:max-w-[520px] lg:flex-[0_1_520px]">
            <h1 className="pb-[30px] text-[clamp(40px,4.3vw,60px)] leading-[1.04] font-bold tracking-[-0.045em]">
              <span className="whitespace-nowrap">
                {t("landing.hero.titleStart")}{" "}
                <span className="text-brand">{t("landing.hero.titleHighlight")}</span>{" "}
                {t("landing.hero.titleEnd")}
              </span>
              <br />
              <span className="relative inline-block whitespace-nowrap">
                {t("landing.hero.titleSecondLine")}
                <DrawnArrow className="absolute top-[92%] -left-[4%] h-auto w-[108%]" />
              </span>
            </h1>

            <p className="max-w-[500px] text-[17px] leading-relaxed text-fg-muted sm:text-lg">
              {t("landing.hero.description")}
            </p>

            {/* The headline features, so the first seconds already show what sets it apart. */}
            <ul
              aria-label={t("landing.hero.highlights.label")}
              className="flex max-w-[520px] flex-wrap gap-2"
            >
              {HIGHLIGHTS.map(({ key, href, inDevelopment }) => (
                <li key={key}>
                  <a
                    href={href}
                    className="group inline-flex items-center gap-2 rounded-full border border-line-strong px-3.5 py-1.5 text-sm font-medium text-fg transition-colors duration-200 hover:border-brand hover:text-brand-text"
                  >
                    {t(`landing.hero.highlights.${key}`)}
                    {inDevelopment && (
                      <span
                        title={t("landing.inDevelopment")}
                        className="size-1.5 shrink-0 rounded-full border border-current opacity-60"
                      >
                        <span className="sr-only">{t("landing.inDevelopment")}</span>
                      </span>
                    )}
                    <IconArrowRight
                      aria-hidden
                      className="size-3.5 opacity-50 transition-[transform,opacity] duration-200 group-hover:translate-x-0.5 group-hover:opacity-100"
                    />
                  </a>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/app"
                className={`${pressable} border-ink-line bg-brand pr-5 pl-[22px] text-brand-fg shadow-[0_4px_0_var(--color-ink-line)] hover:shadow-[0_2px_0_var(--color-ink-line)]`}
              >
                {t("landing.hero.openConsole")}
                <IconArrowRight
                  className="size-[18px] transition-transform duration-150 group-hover:translate-x-[3px]"
                  aria-hidden
                />
              </Link>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className={`${pressable} border-ink-line bg-surface px-[18px] text-fg shadow-[0_4px_0_var(--color-ink-line)] hover:shadow-[0_2px_0_var(--color-ink-line)]`}
              >
                <IconGithub className="size-[18px]" aria-hidden />
                {t("landing.hero.viewOnGithub")}
                <span className="sr-only">{t("landing.hero.opensInNewTab")}</span>
              </a>
            </div>
          </div>

          <div className="relative h-[530px] min-w-0 sm:h-[600px] lg:h-[560px] lg:flex-[1_1_400px]">
            <HeroPreview />
          </div>
        </div>
      </div>
    </section>
  );
}
