import { Dialog as DialogPrimitive } from "radix-ui";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconArrowRight, IconClose, IconRefresh, IconTerminal } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { toast } from "@/components/ui/toast";
import { CodeEditor } from "@/features/endpoints/editor/CodeEditor";

import { useForceState, useSendEvent, useStreamAction, type StreamDetail } from "./api";
import { announceSent } from "./stream-bus";
import { sourceId } from "./stream-emitter";
import { NUMBER } from "./stream-format";

const REGULAR = "__regular__";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b border-line px-5 py-5 last:border-b-0">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** The JSON object written, or null while it is not one. */
function objectOf(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value))
      : null;
  } catch {
    return null;
  }
}

/** Writes an event, starting from the stream's example or one of its notices, and sends it now. */
function SendEvent({ projectId, stream }: { projectId: string; stream: StreamDetail }) {
  const { t } = useTranslation();
  const send = useSendEvent(projectId, stream.id);
  const notices = stream.source === "FIELDS" ? Object.keys(stream.noticeSamples) : [];
  const [kind, setKind] = useState(REGULAR);
  const exampleOf = (name: string) =>
    JSON.stringify(name === REGULAR ? stream.sample : (stream.noticeSamples[name] ?? {}), null, 2);
  const [text, setText] = useState(() => exampleOf(REGULAR));
  const event = objectOf(text);

  return (
    <Section title={t("streams.control.send")}>
      {notices.length > 0 && (
        <Select
          value={kind}
          onValueChange={(next) => {
            setKind(next);
            setText(exampleOf(next));
          }}
          aria-label={t("streams.control.startFrom")}
          options={[
            { value: REGULAR, label: t("streams.control.regular", { name: stream.eventName }) },
            ...notices.map((name) => ({ value: name, label: name })),
          ]}
          className="w-full"
        />
      )}
      <CodeEditor
        value={text}
        onChange={setText}
        language="json"
        errorMessage={t("streams.control.invalidJson")}
        variables={[]}
        label={t("streams.control.send")}
        invalid={event === null}
      />
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setText(exampleOf(kind))}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
        >
          <IconRefresh className="size-3.5" aria-hidden />
          {t("streams.control.reset")}
        </button>
        <Button
          size="sm"
          disabled={event === null || send.isPending}
          onClick={() => {
            if (!event) return;
            send.mutate(event, {
              onSuccess: (sent) => {
                announceSent(stream.id, event);
                toast.success(
                  t("streams.control.sent", {
                    count: sent.clients,
                    value: NUMBER.format(sent.clients),
                  }),
                );
              },
              onError: () => toast.error(t("streams.control.sendFailed")),
            });
          }}
        >
          {t("streams.control.sendNow")}
        </Button>
      </div>
    </Section>
  );
}

/** Puts one source in one of its states now, to see what a client does when that happens. */
function ForceState({ projectId, stream }: { projectId: string; stream: StreamDetail }) {
  const { t } = useTranslation();
  const force = useForceState(projectId, stream.id);
  const sources = Array.from({ length: stream.entityCount }, (_, index) =>
    sourceId(stream.emitter, index),
  );
  const states = stream.emitter.states.map((state) => state.name);
  const [source, setSource] = useState(sources[0] ?? "");
  const [state, setState] = useState(states[0] ?? "");

  return (
    <Section title={t("streams.control.force")}>
      <div className="grid grid-cols-2 gap-3">
        <Select
          value={source}
          onValueChange={setSource}
          aria-label={t("streams.control.source")}
          options={sources.map((id) => ({ value: id, label: id }))}
          className="w-full"
        />
        <Select
          value={state}
          onValueChange={setState}
          aria-label={t("streams.control.state")}
          options={states.map((name) => ({ value: name, label: name }))}
          className="w-full"
        />
      </div>
      <div className="flex justify-end">
        <Button
          size="sm"
          variant="secondary"
          disabled={force.isPending}
          onClick={() =>
            force.mutate(
              { sourceId: source, state },
              {
                onSuccess: () => toast.success(t("streams.control.forced", { source, state })),
                onError: () => toast.error(t("streams.control.forceFailed")),
              },
            )
          }
        >
          {t("streams.control.apply")}
        </Button>
      </div>
    </Section>
  );
}

/** Starts the stream over: the same events again, or the replay from its first one. */
function Restart({ projectId, stream }: { projectId: string; stream: StreamDetail }) {
  const { t } = useTranslation();
  const restart = useStreamAction(projectId, stream.id, "restart");
  const replay = stream.source === "REPLAY";
  return (
    <Section title={t("streams.control.restart")}>
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-fg-muted">
          {replay
            ? t("streams.control.restartReplay")
            : stream.seed === null
              ? t("streams.control.restartFresh")
              : t("streams.control.restartSeed")}
        </p>
        <Button
          size="sm"
          variant="secondary"
          disabled={restart.isPending}
          onClick={() =>
            restart.mutate(undefined, {
              onSuccess: () => toast.success(t("streams.control.restarted")),
              onError: () => toast.error(t("streams.control.restartFailed")),
            })
          }
        >
          {t("streams.control.restartNow")}
        </Button>
      </div>
    </Section>
  );
}

/**
 * Beside pause and record: a side panel to act on the stream by hand, as a test would: send an
 * event now, put a source in a state, start over. It points to the same actions as an API.
 */
export function ControlButton({
  projectId,
  stream,
  onShowApi,
}: {
  projectId: string;
  stream: StreamDetail;
  onShowApi: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const canForce =
    stream.source === "FIELDS" && stream.emitter.enabled && stream.emitter.states.length > 0;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-subtle">
        <IconTerminal className="size-[18px] text-fg-muted" aria-hidden />
        <span className="max-sm:sr-only">{t("streams.control.open")}</span>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay/60 data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[520px] flex-col border-l border-line bg-surface shadow-overlay outline-none data-[state=open]:animate-slide-in-right">
          <div className="flex items-center gap-3 border-b border-line px-5 py-4">
            <DialogPrimitive.Title className="text-base font-semibold">
              {t("streams.control.title")}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              {t("streams.control.description")}
            </DialogPrimitive.Description>
            <DialogPrimitive.Close
              aria-label={t("common.close")}
              className="ml-auto grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
            >
              <IconClose className="size-4" aria-hidden />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <SendEvent projectId={projectId} stream={stream} />
            {canForce && <ForceState projectId={projectId} stream={stream} />}
            <Restart projectId={projectId} stream={stream} />
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onShowApi();
            }}
            className="flex items-center justify-between gap-3 border-t border-line px-5 py-4 text-left text-sm font-medium text-brand-text transition-colors hover:bg-subtle"
          >
            {t("streams.control.fromTests")}
            <IconArrowRight className="size-4" aria-hidden />
          </button>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
