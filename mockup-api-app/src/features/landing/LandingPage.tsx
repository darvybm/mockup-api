import { BandEdge, BAND_COLOR } from "./BandEdge";
import { BuildModes } from "./BuildModes";
import { DataGenerator } from "./DataGenerator";
import { FeatureGrid } from "./FeatureGrid";
import { FrameDivider } from "./FrameDivider";
import { FrameLines } from "./FrameLines";
import { Hero } from "./Hero";
import { LandingFooter } from "./LandingFooter";
import { LandingHeader } from "./LandingHeader";
import { RealtimeStream } from "./RealtimeStream";
import { TryIt } from "./TryIt";

/** Public home page. */
export function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <LandingHeader />
      <main>
        <Hero />

        {/*
          Dark band in both themes, as in the design, entered and left through curved edges.
          data-theme scopes the dark tokens to it, so its text and components use their dark
          variants.
        */}
        <BandEdge side="top" />
        <section
          id="como-funciona"
          data-theme="dark"
          className="relative scroll-mt-24 overflow-hidden text-fg"
          style={{ backgroundColor: BAND_COLOR }}
        >
          {/* Glow and grid fade in from the curved edge, so there is no seam where they meet. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 mask-[linear-gradient(transparent,#000_180px)]"
          >
            <div className="absolute top-[-120px] left-1/2 h-[640px] w-[1100px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(240_129_79/0.11),transparent)]" />
            <div className="absolute inset-x-0 top-0 h-[620px] bg-[linear-gradient(#2C323B_1px,transparent_1px),linear-gradient(90deg,#2C323B_1px,transparent_1px)] mask-[radial-gradient(ellipse_60%_70%_at_50%_10%,#000_10%,transparent_75%)] bg-size-[64px_64px] bg-top" />
          </div>

          <FrameLines />
          <div className="relative mx-auto max-w-[1240px] px-4 sm:px-6">
            <div className="relative flex flex-col gap-12 pt-14 pb-16 sm:px-8 lg:gap-14 lg:pt-16 lg:pb-20">
              <BuildModes />
              <FrameDivider />
              <DataGenerator />
              <FrameDivider />
              <RealtimeStream />
              <FrameDivider />
              <div id="funciones" className="scroll-mt-24">
                <FeatureGrid />
              </div>
            </div>
          </div>
        </section>
        <BandEdge side="bottom" />

        <section className="relative overflow-x-clip">
          <FrameLines />
          <div className="mx-auto flex max-w-[1240px] flex-col gap-20 px-4 pt-16 sm:px-6 lg:pt-24">
            <div className="sm:px-8">
              <TryIt />
            </div>
            <div className="sm:px-8">
              <LandingFooter />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
