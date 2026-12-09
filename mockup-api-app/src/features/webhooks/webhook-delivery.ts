import type { Schemas } from "@/lib/api/client";

type Delivery = Schemas["WebhookDelivery"];
type Signature = Schemas["WebhookSignature"];
export type SignatureStyle = Schemas["WebhookSignatureStyle"];

/** Same limits as the server checks. */
export const DELIVERY_LIMITS = {
  delayMs: 300_000,
  timeoutMs: { min: 1000, max: 60_000 },
  attempts: { min: 2, max: 10 },
  initialDelaySeconds: { min: 1, max: 86_400 },
  multiplier: { min: 1, max: 10 },
  header: 100,
} as const;

export const SIGNATURE_STYLES: readonly SignatureStyle[] = ["TIMESTAMPED", "PREFIXED", "PLAIN"];

/** The header the signature goes in unless told otherwise. */
export const DEFAULT_SIGNATURE_HEADER = "X-Mockup-Signature";

/** What the signature header looks like for each style. */
export const STYLE_SHAPES: Record<SignatureStyle, string> = {
  TIMESTAMPED: "t=1733750000,v1=5f3a…",
  PREFIXED: "sha256=5f3a…",
  PLAIN: "5f3a…",
};

/** Seconds to wait before each retry: the first wait, then each one times the multiplier. */
export function retryWaits(retries: Delivery["retries"]): number[] {
  if (!retries.enabled) return [];
  const waits: number[] = [];
  let wait = retries.initialDelaySeconds;
  for (let attempt = 2; attempt <= retries.maxAttempts; attempt++) {
    waits.push(Math.round(wait));
    wait *= retries.multiplier;
  }
  return waits;
}

/** A span of seconds, short: "45 s", "5 min", "2 h 5 min", "1 d 3 h". */
export function durationLabel(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const minutes = Math.floor(s / 60);
  if (minutes < 60) {
    const rest = s % 60;
    return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest ? `${hours} h ${rest} min` : `${hours} h`;
  }
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return rest ? `${days} d ${rest} h` : `${days} d`;
}

export type DeliveryProblem =
  "delay" | "timeout" | "attempts" | "initialDelay" | "multiplier" | "header";

const within = (value: number, min: number, max: number) =>
  Number.isFinite(value) && value >= min && value <= max;

/** What keeps the delivery and signature settings from being saved. */
export function deliveryProblems(delivery: Delivery, signature: Signature): DeliveryProblem[] {
  const problems: DeliveryProblem[] = [];
  const { retries } = delivery;
  if (
    !within(delivery.delayMinMs, 0, DELIVERY_LIMITS.delayMs) ||
    !within(delivery.delayMaxMs, delivery.delayMinMs, DELIVERY_LIMITS.delayMs)
  ) {
    problems.push("delay");
  }
  if (!within(delivery.timeoutMs, DELIVERY_LIMITS.timeoutMs.min, DELIVERY_LIMITS.timeoutMs.max)) {
    problems.push("timeout");
  }
  if (retries.enabled) {
    const { attempts, initialDelaySeconds, multiplier } = DELIVERY_LIMITS;
    if (!within(retries.maxAttempts, attempts.min, attempts.max)) problems.push("attempts");
    if (!within(retries.initialDelaySeconds, initialDelaySeconds.min, initialDelaySeconds.max)) {
      problems.push("initialDelay");
    }
    if (!within(retries.multiplier, multiplier.min, multiplier.max)) problems.push("multiplier");
  }
  if (signature.enabled && !/^[A-Za-z0-9-]{1,100}$/.test(signature.header.trim())) {
    problems.push("header");
  }
  return problems;
}

export type SnippetLanguage = "node" | "python";

/** Code for the app to check the signature, in Express or Flask, with the secret in an env var. */
export function verifySnippet(style: SignatureStyle, header: string, language: SnippetLanguage) {
  const name = header.trim() || DEFAULT_SIGNATURE_HEADER;
  const timestamped = style === "TIMESTAMPED";
  if (language === "python") {
    const read = timestamped
      ? `    parts = dict(p.split("=", 1) for p in request.headers["${name}"].split(","))
    signed = f"{parts['t']}.".encode() + request.get_data()
    received = parts["v1"]`
      : `    signed = request.get_data()
    received = request.headers["${name}"]${style === "PREFIXED" ? '.removeprefix("sha256=")' : ""}`;
    return `import hashlib, hmac, os
from flask import Flask, abort, request

app = Flask(__name__)
SECRET = os.environ["WEBHOOK_SECRET"].encode()

@app.post("/webhooks")
def webhook():
${read}
    expected = hmac.new(SECRET, signed, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, received):
        abort(400)
    event = request.get_json()
    return "", 200
`;
  }
  const read = timestamped
    ? `  const parts = Object.fromEntries(
    req.get("${name}").split(",").map((part) => part.split("=")),
  );
  const signed = \`\${parts.t}.\${req.body}\`;
  const received = parts.v1;`
    : `  const signed = req.body;
  const received = req.get("${name}")${style === "PREFIXED" ? '.replace("sha256=", "")' : ""};`;
  return `import crypto from "node:crypto";
import express from "express";

const app = express();
const secret = process.env.WEBHOOK_SECRET;

// The raw body: the signature covers the bytes as they arrived.
app.post("/webhooks", express.raw({ type: "application/json" }), (req, res) => {
${read}
  const expected = crypto.createHmac("sha256", secret).update(signed).digest("hex");
  const valid =
    expected.length === received.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
  if (!valid) return res.sendStatus(400);
  const event = JSON.parse(req.body);
  res.sendStatus(200);
});
`;
}
