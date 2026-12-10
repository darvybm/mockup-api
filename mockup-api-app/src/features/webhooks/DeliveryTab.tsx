import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  IconEye,
  IconEyeClosed,
  IconRefresh,
  IconSend,
  IconShield,
  IconClock,
} from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { HelpHint } from "@/components/ui/HelpHint";
import { NumberInput } from "@/components/ui/NumberInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { DestinationList } from "@/features/connectors/DestinationList";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import type { Schemas } from "@/lib/api/client";
import { cn } from "@/lib/cn";

import { useWebhookAction } from "./api";
import {
  DELIVERY_LIMITS,
  deliveryProblems,
  durationLabel,
  retryWaits,
  SIGNATURE_STYLES,
  STYLE_SHAPES,
  verifySnippet,
  type DeliveryProblem,
  type SnippetLanguage,
} from "./webhook-delivery";

type Delivery = Schemas["WebhookDelivery"];
type Signature = Schemas["WebhookSignature"];
type DelayMode = "instant" | "seconds" | "custom";
type Unit = "seconds" | "minutes" | "hours";

const METHODS: readonly Delivery["method"][] = ["POST", "PUT", "PATCH"];
const UNIT_SECONDS: Record<Unit, number> = { seconds: 1, minutes: 60, hours: 3600 };
/** "Unos segundos": what a payment provider usually takes to confirm. */
const SECONDS_DELAY = { min: 1000, max: 3000 };

const delayModeOf = (delivery: Delivery): DelayMode =>
  delivery.delayMinMs === 0 && delivery.delayMaxMs === 0
    ? "instant"
    : delivery.delayMinMs === SECONDS_DELAY.min && delivery.delayMaxMs === SECONDS_DELAY.max
      ? "seconds"
      : "custom";

const unitOf = (seconds: number): Unit =>
  seconds >= 3600 && seconds % 3600 === 0
    ? "hours"
    : seconds >= 60 && seconds % 60 === 0
      ? "minutes"
      : "seconds";

/** One card of the tab, titled with an icon and with its switch or help on the right. */
function Card({
  icon: Icon,
  title,
  aside,
  children,
}: {
  icon: typeof IconSend;
  title: string;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5 rounded-2xl bg-surface p-5 shadow-card">
      <div className="flex min-h-8 flex-wrap items-center gap-2">
        <Icon className="size-[18px] shrink-0 text-fg-muted" aria-hidden />
        <h3 className="text-sm font-semibold">{title}</h3>
        {aside && <div className="ml-auto flex flex-wrap items-center gap-2">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** A labelled setting: its name on the left and the control on the right, stacked on phones. */
function Row({
  label,
  htmlFor,
  help,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  help?: ReactNode;
  error?: string | false;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-center sm:gap-4">
      <div className="flex items-center gap-1">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-medium text-fg">
            {label}
          </label>
        ) : (
          <span className="text-sm font-medium text-fg">{label}</span>
        )}
        {help}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        {children}
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    </div>
  );
}

/** The attempts of one event as a line: each dot an attempt, the gaps the waits between them. */
function RetryTimeline({ waits, timeoutMs }: { waits: number[]; timeoutMs: number }) {
  const { t } = useTranslation();
  const total =
    waits.reduce((sum, wait) => sum + wait, 0) + (timeoutMs / 1000) * (waits.length + 1);
  return (
    <figure className="flex flex-col gap-3 rounded-xl bg-canvas/60 p-4">
      <figcaption className="sr-only">{t("webhooks.delivery.retries.timeline")}</figcaption>
      <ol className="flex flex-col">
        {[0, ...waits].map((wait, index, all) => {
          // When it goes out, counted from the first attempt.
          const at = all.slice(0, index + 1).reduce((sum, value) => sum + value, 0);
          return (
            <li
              // oxlint-disable-next-line no-array-index-key -- attempts are their place in the list
              key={index}
              className="grid grid-cols-[4.5rem_6.5rem_minmax(0,1fr)] items-baseline gap-3 border-b border-line py-1.5 text-sm tabular-nums last:border-b-0 sm:grid-cols-[5.5rem_7.5rem_minmax(0,1fr)]"
            >
              <span className="text-fg-muted">
                {t("webhooks.delivery.retries.attempt", { n: index + 1 })}
              </span>
              <span className={cn("font-medium", index === 0 ? "text-brand-text" : "text-fg")}>
                {index === 0 ? t("webhooks.delivery.retries.atOnce") : durationLabel(at)}
              </span>
              <span className="text-xs whitespace-nowrap text-fg-subtle">
                {index > 0 && t("webhooks.delivery.retries.waited", { time: durationLabel(wait) })}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-fg-muted">
        {waits.length === 0
          ? t("webhooks.delivery.retries.once")
          : t("webhooks.delivery.retries.givesUp", { time: durationLabel(total) })}
      </p>
    </figure>
  );
}

/** The shared secret: hidden until asked, copied in a click, rotated after a warning. */
function SecretField({
  secret,
  projectId,
  webhookId,
  onRotated,
}: {
  secret: string;
  projectId: string;
  webhookId: string;
  onRotated: (secret: string) => void;
}) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const rotate = useWebhookAction(projectId, webhookId, "secret");
  const prefix = secret.slice(0, secret.indexOf("_") + 1);

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <code className="flex h-10 min-w-0 flex-1 items-center truncate rounded-xl border border-line bg-canvas px-3 font-mono text-sm text-fg">
        {shown ? secret : `${prefix}${"•".repeat(24)}`}
      </code>
      <button
        type="button"
        onClick={() => setShown((current) => !current)}
        aria-label={t(
          shown ? "webhooks.delivery.signature.hide" : "webhooks.delivery.signature.show",
        )}
        aria-pressed={shown}
        className="grid size-10 place-items-center rounded-xl border border-line text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
      >
        {shown ? (
          <IconEyeClosed className="size-4" aria-hidden />
        ) : (
          <IconEye className="size-4" aria-hidden />
        )}
      </button>
      <CopyButton
        value={secret}
        label={t("webhooks.delivery.signature.copy")}
        className="size-10 rounded-xl border border-line"
      />
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3.5 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-subtle"
      >
        <IconRefresh className="size-4 text-fg-muted" aria-hidden />
        {t("webhooks.delivery.signature.rotate")}
      </button>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent
          title={t("webhooks.delivery.signature.rotateTitle")}
          description={t("webhooks.delivery.signature.rotateDescription")}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                {t("common.cancel")}
              </Button>
              <Button
                variant="danger"
                disabled={rotate.isPending}
                onClick={() =>
                  rotate.mutate(undefined, {
                    onSuccess: (saved) => {
                      onRotated(saved.signature.secret);
                      setConfirming(false);
                      setShown(true);
                      toast.success(t("webhooks.delivery.signature.rotated"));
                    },
                    onError: () => toast.error(t("webhooks.delivery.signature.rotateError")),
                  })
                }
              >
                {t("webhooks.delivery.signature.rotateConfirm")}
              </Button>
            </>
          }
        />
      </Dialog>
    </div>
  );
}

/** How the app checks the signature, in its language, ready to copy. */
function VerifySnippet({ signature }: { signature: Signature }) {
  const { t } = useTranslation();
  const [language, setLanguage] = useState<SnippetLanguage>("node");
  const code = verifySnippet(signature.style, signature.header, language);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-fg">
          {t("webhooks.delivery.signature.verify")}
        </span>
        <div className="flex items-center gap-2">
          <CopyButton value={code} label={t("webhooks.delivery.signature.copyCode")} />
          <SegmentedControl
            legend={t("webhooks.delivery.signature.language")}
            name="webhook-snippet-language"
            value={language}
            onChange={setLanguage}
            options={[
              { value: "node", label: "Node" },
              { value: "python", label: "Python" },
            ]}
          />
        </div>
      </div>
      <CodeViewer
        value={code}
        language="text"
        label={t("webhooks.delivery.signature.verify")}
        maxHeight="24rem"
      />
    </div>
  );
}

/**
 * How the webhook is delivered: the method, the wait before sending, how long the app has to
 * answer, the retries when it fails, and the signature it checks.
 */
export function DeliveryTab({
  delivery,
  signature,
  onDelivery,
  onSignature,
  onRotated,
  projectId,
  webhookId,
  showErrors,
}: {
  delivery: Delivery;
  signature: Signature;
  onDelivery: (delivery: Delivery) => void;
  onSignature: (signature: Signature) => void;
  /** The new secret, rotated on the server, to keep in what is being edited. */
  onRotated: (secret: string) => void;
  projectId: string;
  webhookId: string;
  showErrors: boolean;
}) {
  const { t } = useTranslation();
  const [customDelay, setCustomDelay] = useState(() => delayModeOf(delivery) === "custom");
  const delayMode: DelayMode = customDelay ? "custom" : delayModeOf(delivery);
  const { retries } = delivery;
  const [unit, setUnit] = useState<Unit>(() => unitOf(retries.initialDelaySeconds));
  const problems = new Set<DeliveryProblem>(
    showErrors ? deliveryProblems(delivery, signature) : [],
  );
  const setRetries = (patch: Partial<Delivery["retries"]>) =>
    onDelivery({ ...delivery, retries: { ...retries, ...patch } });

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <Card icon={IconSend} title={t("webhooks.delivery.send.title")}>
        <Row label={t("webhooks.delivery.send.method")}>
          <div className="w-fit">
            <SegmentedControl
              legend={t("webhooks.delivery.send.method")}
              name="webhook-method"
              value={delivery.method}
              onChange={(method) => onDelivery({ ...delivery, method })}
              options={METHODS.map((method) => ({ value: method, label: method }))}
            />
          </div>
        </Row>
        <Row
          label={t("webhooks.delivery.send.delay")}
          help={
            <HelpHint label={t("webhooks.delivery.send.delayHelpLabel")}>
              {t("webhooks.delivery.send.delayHelp")}
            </HelpHint>
          }
          error={problems.has("delay") && t("webhooks.delivery.errors.delay")}
        >
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl
              legend={t("webhooks.delivery.send.delay")}
              name="webhook-delay"
              value={delayMode}
              onChange={(mode) => {
                setCustomDelay(mode === "custom");
                if (mode === "instant") onDelivery({ ...delivery, delayMinMs: 0, delayMaxMs: 0 });
                if (mode === "seconds") {
                  onDelivery({
                    ...delivery,
                    delayMinMs: SECONDS_DELAY.min,
                    delayMaxMs: SECONDS_DELAY.max,
                  });
                }
              }}
              options={[
                { value: "instant", label: t("webhooks.delivery.send.instant") },
                { value: "seconds", label: t("webhooks.delivery.send.seconds") },
                { value: "custom", label: t("webhooks.delivery.send.custom") },
              ]}
            />
            {delayMode === "custom" && (
              <span className="flex items-center gap-2 text-sm text-fg-muted">
                <span className="w-28">
                  <NumberInput
                    id="webhook-delay-min"
                    value={delivery.delayMinMs / 1000}
                    onChange={(value) =>
                      onDelivery({ ...delivery, delayMinMs: Math.round(value * 1000) })
                    }
                    min={0}
                    max={DELIVERY_LIMITS.delayMs / 1000}
                    step={0.5}
                    unit="s"
                    invalid={problems.has("delay")}
                  />
                </span>
                {t("webhooks.delivery.send.to")}
                <span className="w-28">
                  <NumberInput
                    id="webhook-delay-max"
                    value={delivery.delayMaxMs / 1000}
                    onChange={(value) =>
                      onDelivery({ ...delivery, delayMaxMs: Math.round(value * 1000) })
                    }
                    min={0}
                    max={DELIVERY_LIMITS.delayMs / 1000}
                    step={0.5}
                    unit="s"
                    invalid={problems.has("delay")}
                  />
                </span>
              </span>
            )}
          </div>
        </Row>
        <Row
          label={t("webhooks.delivery.send.timeout")}
          htmlFor="webhook-timeout"
          help={
            <HelpHint label={t("webhooks.delivery.send.timeoutHelpLabel")}>
              {t("webhooks.delivery.send.timeoutHelp")}
            </HelpHint>
          }
          error={problems.has("timeout") && t("webhooks.delivery.errors.timeout")}
        >
          <span className="w-28">
            <NumberInput
              id="webhook-timeout"
              value={delivery.timeoutMs / 1000}
              onChange={(value) => onDelivery({ ...delivery, timeoutMs: Math.round(value * 1000) })}
              min={DELIVERY_LIMITS.timeoutMs.min / 1000}
              max={DELIVERY_LIMITS.timeoutMs.max / 1000}
              unit="s"
              invalid={problems.has("timeout")}
            />
          </span>
        </Row>
      </Card>

      <Card
        icon={IconClock}
        title={t("webhooks.delivery.retries.title")}
        aside={
          <label className="flex items-center gap-2 text-sm text-fg-muted">
            {t(retries.enabled ? "webhooks.delivery.on" : "webhooks.delivery.off")}
            <Switch
              checked={retries.enabled}
              onCheckedChange={(enabled) => setRetries({ enabled })}
              aria-label={t("webhooks.delivery.retries.title")}
            />
          </label>
        }
      >
        {retries.enabled && (
          <>
            <Row
              label={t("webhooks.delivery.retries.attempts")}
              htmlFor="webhook-attempts"
              error={problems.has("attempts") && t("webhooks.delivery.errors.attempts")}
            >
              <span className="w-28">
                <NumberInput
                  id="webhook-attempts"
                  value={retries.maxAttempts}
                  onChange={(maxAttempts) => setRetries({ maxAttempts })}
                  min={DELIVERY_LIMITS.attempts.min}
                  max={DELIVERY_LIMITS.attempts.max}
                  invalid={problems.has("attempts")}
                />
              </span>
            </Row>
            <Row
              label={t("webhooks.delivery.retries.firstWait")}
              htmlFor="webhook-first-wait"
              error={problems.has("initialDelay") && t("webhooks.delivery.errors.initialDelay")}
            >
              <span className="flex items-center gap-2">
                <span className="w-28">
                  <NumberInput
                    id="webhook-first-wait"
                    value={retries.initialDelaySeconds / UNIT_SECONDS[unit]}
                    onChange={(value) =>
                      setRetries({ initialDelaySeconds: Math.round(value * UNIT_SECONDS[unit]) })
                    }
                    min={1}
                    max={DELIVERY_LIMITS.initialDelaySeconds.max / UNIT_SECONDS[unit]}
                    invalid={problems.has("initialDelay")}
                  />
                </span>
                <Select
                  aria-label={t("webhooks.delivery.retries.unit")}
                  value={unit}
                  onValueChange={(next) => {
                    setUnit(next);
                    setRetries({
                      initialDelaySeconds: Math.round(
                        (retries.initialDelaySeconds / UNIT_SECONDS[unit]) * UNIT_SECONDS[next],
                      ),
                    });
                  }}
                  options={(["seconds", "minutes", "hours"] as const).map((option) => ({
                    value: option,
                    label: t(`webhooks.delivery.retries.units.${option}`),
                  }))}
                  className="w-32"
                />
              </span>
            </Row>
            <Row
              label={t("webhooks.delivery.retries.multiplier")}
              htmlFor="webhook-multiplier"
              help={
                <HelpHint label={t("webhooks.delivery.retries.multiplierHelpLabel")}>
                  {t("webhooks.delivery.retries.multiplierHelp")}
                </HelpHint>
              }
              error={problems.has("multiplier") && t("webhooks.delivery.errors.multiplier")}
            >
              <span className="w-28">
                <NumberInput
                  id="webhook-multiplier"
                  value={retries.multiplier}
                  onChange={(multiplier) => setRetries({ multiplier })}
                  min={DELIVERY_LIMITS.multiplier.min}
                  max={DELIVERY_LIMITS.multiplier.max}
                  step={0.5}
                  unit="×"
                  invalid={problems.has("multiplier")}
                />
              </span>
            </Row>
          </>
        )}
        <RetryTimeline waits={retryWaits(retries)} timeoutMs={delivery.timeoutMs} />
      </Card>

      <Card
        icon={IconShield}
        title={t("webhooks.delivery.signature.title")}
        aside={
          <label className="flex items-center gap-2 text-sm text-fg-muted">
            {t(signature.enabled ? "webhooks.delivery.on" : "webhooks.delivery.off")}
            <Switch
              checked={signature.enabled}
              onCheckedChange={(enabled) => onSignature({ ...signature, enabled })}
              aria-label={t("webhooks.delivery.signature.title")}
            />
          </label>
        }
      >
        {signature.enabled ? (
          <>
            <fieldset className="grid gap-2 sm:grid-cols-3">
              <legend className="sr-only">{t("webhooks.delivery.signature.style")}</legend>
              {SIGNATURE_STYLES.map((style) => {
                const selected = style === signature.style;
                return (
                  <label
                    key={style}
                    className={cn(
                      "flex cursor-pointer flex-col gap-1 rounded-xl border px-3.5 py-3 transition-colors",
                      "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                      selected
                        ? "border-brand bg-brand-soft/40"
                        : "border-line hover:border-line-strong",
                    )}
                  >
                    <input
                      type="radio"
                      name="webhook-signature-style"
                      value={style}
                      checked={selected}
                      onChange={() => onSignature({ ...signature, style })}
                      className="sr-only"
                    />
                    <span className="text-sm font-medium text-fg">
                      {t(`webhooks.delivery.signature.styles.${style}`)}
                    </span>
                    <span className="truncate font-mono text-[11px] text-fg-muted">
                      {STYLE_SHAPES[style]}
                    </span>
                  </label>
                );
              })}
            </fieldset>
            <Row
              label={t("webhooks.delivery.signature.header")}
              htmlFor="webhook-signature-header"
              error={problems.has("header") && t("webhooks.delivery.errors.header")}
            >
              <input
                id="webhook-signature-header"
                value={signature.header}
                onChange={(event) => onSignature({ ...signature, header: event.target.value })}
                maxLength={DELIVERY_LIMITS.header}
                spellCheck={false}
                autoComplete="off"
                aria-invalid={problems.has("header")}
                className={cn(
                  "h-10 w-full max-w-sm rounded-xl border bg-surface px-3 font-mono text-sm transition-colors outline-none focus:border-brand",
                  problems.has("header") ? "border-danger" : "border-line",
                )}
              />
            </Row>
            <Row
              label={t("webhooks.delivery.signature.secret")}
              help={
                <HelpHint label={t("webhooks.delivery.signature.secretHelpLabel")}>
                  {t("webhooks.delivery.signature.secretHelp")}
                </HelpHint>
              }
            >
              <SecretField
                secret={signature.secret}
                projectId={projectId}
                webhookId={webhookId}
                onRotated={onRotated}
              />
            </Row>
            <VerifySnippet signature={signature} />
          </>
        ) : (
          <p className="text-sm text-fg-muted">{t("webhooks.delivery.signature.offHint")}</p>
        )}
      </Card>

      {/* Destination cards are cards of their own: a heading over them, no card around. */}
      <section aria-labelledby="webhook-destinations" className="mt-4 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <IconSend className="size-[18px] shrink-0 text-fg-muted" aria-hidden />
          <h3 id="webhook-destinations" className="text-sm font-semibold">
            {t("connectors.destinations.webhookTitle")}
          </h3>
          <HelpHint label={t("connectors.destinations.webhookTitle")}>
            {t("connectors.destinations.webhookHelp")}
          </HelpHint>
        </div>
        <DestinationList
          projectId={projectId}
          owner={{ kind: "webhook", id: webhookId }}
          fields={WEBHOOK_KEYS}
          addHint={t("connectors.destinations.webhookAddHint")}
          className="sm:grid-cols-2"
        />
      </section>
    </div>
  );
}

/** What a webhook's deliveries can be grouped by in services that partition. */
const WEBHOOK_KEYS = ["eventType", "deliveryId"];
