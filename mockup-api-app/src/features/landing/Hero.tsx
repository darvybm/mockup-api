import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";

import { IconArrowRight, IconGithub } from "@/components/icons";
import { GITHUB_URL } from "@/lib/links";
import { useTicker } from "@/lib/use-ticker";

import { BackgroundStroke, DrawnArrow } from "./DrawnArrow";
import { FrameLines } from "./FrameLines";
import { HeroPreview } from "./HeroPreview";
import { ScrambleText } from "./ScrambleText";

/** Headline features, each linking to the section that explains it. */
const HIGHLIGHTS = [
  { key: "endpoints", href: "#endpoints", inDevelopment: false },
  { key: "streaming", href: "#streaming", inDevelopment: true },
  { key: "scenarios", href: "#funciones", inDevelopment: false },
] as const;

/** Chunky buttons with a solid bottom shadow that presses down on hover, as in the design. */
const pressable =
  "group inline-flex h-[50px] items-center gap-2.5 rounded-[14px] border-[1.5px] text-[15px] font-semibold transition-[transform,box-shadow] duration-150 hover:translate-y-0.5";

/** How often the highlighted word decodes again, slow enough to read as a pulse, not a distraction. */
const DECODE_EVERY_MS = 7000;

export function Hero() {
  const { t } = useTranslation();
  const [decodeRound, setDecodeRound] = useState(0);
  useTicker(true, DECODE_EVERY_MS, () => setDecodeRound((round) => round + 1));

  return (
    <section className="relative overflow-hidden bg-[linear-gradient(180deg,var(--color-canvas)_0%,var(--color-canvas)_45%,var(--color-warm)_100%)]">
      <div
        aria-hidden
        className="pointer-events-none absolute top-20 -right-30 h-[620px] w-[820px] rounded-full bg-[radial-gradient(closest-side,var(--color-glow),transparent)]"
      />
      <FrameLines />
      {/* Same frame as every landing section: the page guide lines run along its padding. */}
      <div className="mx-auto max-w-frame px-4 sm:px-6">
        <div className="relative flex flex-col gap-14 pt-14 pb-14 sm:px-8 sm:pb-20 lg:min-h-[620px] lg:flex-row lg:items-center lg:gap-10 lg:pt-[72px] lg:pb-24 3xl:min-h-[700px] 3xl:gap-16">
          <BackgroundStroke />

          <div className="relative z-10 flex min-w-0 flex-col gap-6 lg:max-w-[520px] lg:flex-[0_1_520px] 3xl:max-w-[600px] 3xl:flex-[0_1_600px]">
            <h1 className="relative pb-[78px] text-[clamp(44px,5vw,72px)] leading-[0.94] font-extrabold tracking-[-0.045em] lg:pb-[56px] 3xl:text-[84px]">
              <span className="inline-block whitespace-pre-line">
                {t("landing.hero.titleStart")}{" "}
                {/*
                  The word decodes like data arriving. A transparent copy holds its width and is
                  what screen readers and selection get; the scramble is drawn over it.
                */}
                <span className="inline-grid text-brand">
                  <span className="col-start-1 row-start-1 text-transparent">
                    {t("landing.hero.titleHighlight")}
                  </span>
                  <span
                    aria-hidden
                    className="pointer-events-none col-start-1 row-start-1 select-none"
                  >
                    <ScrambleText
                      key={decodeRound}
                      value={t("landing.hero.titleHighlight")}
                      decodeOnMount
                      delayMs={decodeRound === 0 ? 350 : 0}
                    />
                  </span>
                </span>
                {t("landing.hero.titleEnd")}
                {/*
                  Placed against the h1, which spans the column: on wide screens the stroke runs past
                  the column, so its downturn falls in the gutter beside the paragraph, not on it.
                */}
                <DrawnArrow className="absolute top-[calc(100%-64px)] left-0 h-auto w-full lg:top-[calc(100%-42px)] lg:w-[calc(100%+32px)]" />
              </span>
            </h1>

            {/* The promise leads the paragraph; it and the key phrase are a shade darker than the rest. */}
            <p className="max-w-[500px] text-[17px] leading-relaxed text-pretty text-fg-muted sm:text-lg 3xl:max-w-[580px] 3xl:text-xl">
              <span className="font-medium text-fg">{t("landing.hero.tagline")}</span>{" "}
              <Trans
                i18nKey="landing.hero.description"
                components={{ em: <span className="font-medium text-fg" /> }}
              />
            </p>

            {/* The headline features, so the first seconds already show what sets it apart. */}
            <ul
              aria-label={t("landing.hero.highlights.label")}
              className="flex max-w-[520px] flex-wrap gap-2 3xl:max-w-[600px]"
            >
              {HIGHLIGHTS.map(({ key, href, inDevelopment }) => (
                <li key={key}>
                  <a
                    href={href}
                    className="group inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 text-[13px] font-medium text-fg transition-colors duration-200 hover:border-brand hover:text-brand-text"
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
                  </a>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/app"
                className={`${pressable} border-press-brand bg-brand pr-5 pl-[22px] text-brand-fg shadow-[0_4px_0_var(--color-press-brand)] hover:shadow-[0_2px_0_var(--color-press-brand)]`}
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
                className={`${pressable} border-press-neutral-edge bg-surface px-[18px] text-fg shadow-[0_4px_0_var(--color-press-neutral)] hover:shadow-[0_2px_0_var(--color-press-neutral)]`}
              >
                <IconGithub className="size-[18px]" aria-hidden />
                {t("landing.hero.viewOnGithub")}
                <span className="sr-only">{t("landing.hero.opensInNewTab")}</span>
              </a>
            </div>
          </div>

          <div className="relative h-[530px] min-w-0 sm:h-[600px] lg:h-[560px] lg:flex-[1_1_400px] 3xl:h-[620px]">
            <HeroPreview />
          </div>
        </div>
      </div>
    </section>
  );
}
