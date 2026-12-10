import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconShield } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";

/**
 * "¿La olvidaste?": in a self-hosted MockupAPI an administrator manages the accounts, so the way
 * back in is to ask one, with a message ready to send that says what to do.
 */
export function ForgotPassword({ username }: { username: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const who = username.trim();
  const message = t(who ? "auth.forgot.messageNamed" : "auth.forgot.message", {
    username: who,
    url: globalThis.location.origin,
  });
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm text-fg-muted transition-colors hover:text-brand-text"
      >
        {t("auth.login.forgot")}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={t("auth.forgot.title")}
          description={t("auth.forgot.description")}
          footer={
            <DialogClose asChild>
              <Button>{t("auth.forgot.done")}</Button>
            </DialogClose>
          }
        >
          <div className="flex flex-col gap-5">
            <ol className="flex flex-col gap-3 text-sm">
              {(["ask", "reset", "change"] as const).map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-semibold text-brand-text tabular-nums">
                    {index + 1}
                  </span>
                  <span className="pt-0.5 text-fg-muted">{t(`auth.forgot.steps.${step}`)}</span>
                </li>
              ))}
            </ol>
            <div className="flex flex-col gap-2">
              <span className="flex items-center justify-between gap-3 text-sm font-medium">
                {t("auth.forgot.messageLabel")}
                <CopyButton value={message} label={t("auth.forgot.copy")} />
              </span>
              <p className="rounded-xl bg-subtle px-4 py-3 text-sm leading-relaxed text-fg">
                {message}
              </p>
            </div>
            <p className="flex items-start gap-2 text-xs text-fg-subtle">
              <IconShield className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t("auth.forgot.why")}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
