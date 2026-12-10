import type { TFunction } from "i18next";

/** A step's length as people say it: "45 s", "2 min", "1 h 30 min". */
export function durationLabel(seconds: number, t: TFunction) {
  if (seconds < 60) return t("scenarios.sequences.time.seconds", { count: seconds });
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const parts = [
    hours > 0 && t("scenarios.sequences.time.hours", { count: hours }),
    minutes > 0 && t("scenarios.sequences.time.minutes", { count: minutes }),
    rest > 0 && t("scenarios.sequences.time.seconds", { count: rest }),
  ];
  return parts.filter(Boolean).join(" ");
}

/** A countdown such as "1:05" or "12:00:30". */
export function clock(seconds: number) {
  const whole = Math.max(0, Math.ceil(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}
