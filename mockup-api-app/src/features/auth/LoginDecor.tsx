import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/cn";

/** A small card that drifts gently; each one at its own pace and tilt. */
function Floating({
  className,
  delay,
  duration,
  rotate,
  children,
}: {
  className: string;
  delay: number;
  duration: number;
  rotate: number;
  children: ReactNode;
}) {
  const style = {
    "--float-rotate": `${rotate}deg`,
    animationDelay: `${delay}ms`,
    animationDuration: `${duration}ms`,
  } as CSSProperties;
  return (
    <div className={cn("absolute animate-float", className)} style={style}>
      {children}
    </div>
  );
}

const chip =
  "flex items-center gap-2.5 rounded-2xl bg-surface px-4 py-2.5 font-mono text-[13px] shadow-[0_12px_32px_rgb(14_17_22/0.10)]";

/**
 * Decorative API traffic around the sign-in card: requests, a response, a rule and the live
 * inspector. Hidden from assistive technology and on small screens.
 */
export function LoginDecor() {
  const { t } = useTranslation();

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
      {/* Brand stroke: from the dots at the bottom left, behind the card, out to the right. */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        className="absolute inset-0 size-full text-stroke-faint"
      >
        <g fill="currentColor">
          <circle cx="150" cy="790" r="11" />
          <circle cx="192" cy="772" r="11" />
          <circle cx="234" cy="754" r="11" />
        </g>
        <path
          d="M272 732C360 700 400 640 440 540C480 430 520 360 600 330C700 300 840 330 980 300C1080 280 1160 300 1250 300"
          pathLength={1}
          strokeDasharray="1"
          stroke="currentColor"
          strokeWidth={22}
          strokeLinecap="round"
          className="animate-draw"
          style={{ animationDuration: "2.6s", animationDelay: "200ms" }}
        />
        <path
          d="M1214 258l44 42-44 42"
          pathLength={1}
          strokeDasharray="1"
          stroke="currentColor"
          strokeWidth={22}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-draw"
          style={{ animationDuration: "450ms", animationDelay: "2.7s" }}
        />
      </svg>

      <Floating className="top-[24%] left-[9%]" delay={0} duration={6400} rotate={-2}>
        <div className={chip}>
          <span className="rounded-md bg-method-get/12 px-1.5 py-0.5 font-semibold text-method-get">
            GET
          </span>
          <span className="text-fg">/books?page=2</span>
          <span className="text-success">200</span>
          <span className="text-fg-subtle">34 ms</span>
        </div>
      </Floating>

      <Floating className="top-[46%] left-[11%]" delay={900} duration={7200} rotate={0}>
        <div className="w-64 overflow-hidden rounded-2xl bg-[#1C2026] font-mono text-xs shadow-[0_16px_40px_rgb(14_17_22/0.22)]">
          <div className="border-b border-white/10 px-4 py-2.5 text-[#8A93A0]">
            <span className="flex justify-between">
              {t("auth.login.response")}
              <span className="text-[#86D5AE]">200</span>
            </span>
          </div>
          <div className="px-4 py-3 leading-relaxed text-[#EDEFF3]">
            {"{ "}
            <span className="text-[#9DBDF2]">"id"</span>: <span className="text-[#E8C170]">42</span>
            ,
            <br />
            {"  "}
            <span className="text-[#9DBDF2]">"title"</span>:{" "}
            <span className="text-[#86D5AE]">"El nombre…"</span>
            {" }"}
          </div>
        </div>
      </Floating>

      <Floating className="top-[71%] left-[16%]" delay={400} duration={5600} rotate={0}>
        <div className="flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm shadow-[0_12px_32px_rgb(14_17_22/0.10)]">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-70" />
            <span className="relative inline-flex size-2 rounded-full bg-success" />
          </span>
          {t("auth.login.listening")}
        </div>
      </Floating>

      <Floating className="top-[27%] right-[13%]" delay={600} duration={6800} rotate={2}>
        <div className={chip}>
          <span className="rounded-md bg-method-post/12 px-1.5 py-0.5 font-semibold text-method-post">
            POST
          </span>
          <span className="text-fg">/auth/login</span>
          <span className="text-success">201</span>
        </div>
      </Floating>

      <Floating className="top-[50%] right-[12%]" delay={1300} duration={7600} rotate={0}>
        <div className={chip}>
          <span className="text-fg-subtle">{t("auth.login.if")}</span>
          <span className="rounded-md bg-subtle px-1.5 py-0.5 text-fg">X-Role</span>
          <span className="text-fg-subtle">=</span>
          <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-brand-soft-fg">admin</span>
          <span className="text-fg-subtle">→</span>
          <span className="font-semibold text-success">200</span>
        </div>
      </Floating>

      <Floating className="top-[70%] right-[14%]" delay={200} duration={6000} rotate={0}>
        <div className="rounded-xl border border-dashed border-line-strong px-4 py-2 font-mono text-xs text-fg-subtle">
          {t("auth.login.realApi")}
          {[0, 200, 400].map((delay) => (
            <span key={delay} className="animate-blink" style={{ animationDelay: `${delay}ms` }}>
              .
            </span>
          ))}
        </div>
      </Floating>
    </div>
  );
}
