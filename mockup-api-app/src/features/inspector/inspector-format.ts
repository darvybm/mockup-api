export const statusColor = (status: number) =>
  status >= 500
    ? "text-danger"
    : status >= 400
      ? "text-warning"
      : status >= 300
        ? "text-fg-muted"
        : "text-success";

/**
 * Error fills for the chart and the status filters, validated for color vision deficiency on
 * both themes (the theme's warning and danger are too close for that).
 */
export const CLIENT_ERROR_FILL = "bg-[light-dark(#e3a52b,#c79327)]";
export const SERVER_ERROR_FILL = "bg-[light-dark(#b64235,#b53a36)]";

export const STATUS_CLASSES = ["all", "2xx", "3xx", "4xx", "5xx"] as const;
export type StatusClass = (typeof STATUS_CLASSES)[number];

/** Whether a status belongs to a class such as "4xx". */
export const inStatusClass = (status: number, statusClass: StatusClass) =>
  statusClass === "all" || Math.floor(status / 100) === Number(statusClass[0]);

/** Credential values come masked from the server: they cannot be sent again. */
export const isMasked = (value: string) => value.includes("••••");
