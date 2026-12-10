import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  IconDelete,
  IconEdit,
  IconKey,
  IconMore,
  IconPause,
  IconPlay,
  IconPlus,
  IllustrationSearch,
  IllustrationUsers,
} from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar } from "@/components/ui/FilterBar";
import { FilterPills } from "@/components/ui/FilterPills";
import { HelpHint } from "@/components/ui/HelpHint";
import { SearchInput } from "@/components/ui/SearchInput";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { useCurrentUser } from "@/features/auth/api";
import { ApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";

import { initials, useDeleteUser, useUpdateUser, useUsers, type User } from "./api";
import { ResetPasswordDialog, UserDialog } from "./UserDialogs";

type Filter = "all" | "admins" | "disabled";
type Open = { intent: "edit" | "password" | "delete"; user: User } | { intent: "new" } | null;

const DATE = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric" });
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** The accounts of this MockupAPI: who can sign in, with what role, and whether they still can. */
export function UsersPage() {
  const { t } = useTranslation();
  const me = useCurrentUser();
  const users = useUsers();
  const update = useUpdateUser();
  const remove = useDeleteUser();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const search = normalize(useDeferredValue(query).trim());
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  const all = users.data?.content ?? [];
  const visible = all
    .filter((user) =>
      filter === "admins" ? user.role === "ADMIN" : filter === "disabled" ? !user.enabled : true,
    )
    .filter((user) => normalize(`${user.name} ${user.username} ${user.email}`).includes(search));

  const failed = (error: unknown) =>
    toast.error(
      error instanceof ApiError && error.detail ? error.detail : t("admin.toasts.saveFailed"),
    );
  const toggle = (user: User) =>
    update.mutate(
      {
        id: user.id,
        body: { name: user.name, email: user.email, role: user.role, enabled: !user.enabled },
      },
      {
        onSuccess: () =>
          toast.success(
            t(user.enabled ? "admin.toasts.disabled" : "admin.toasts.enabled"),
            user.name,
          ),
        onError: failed,
      },
    );

  const newButton = (
    <button
      type="button"
      onClick={() => setOpen({ intent: "new" })}
      className="group/new inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
    >
      <IconPlus
        className="size-[18px] transition-transform duration-300 group-hover/new:rotate-90"
        aria-hidden
      />
      {t("admin.new")}
    </button>
  );

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px] lg:-inset-x-6"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <span className="flex items-center gap-2">
            <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
              {t("admin.title")}
            </h1>
            <HelpHint label={t("admin.title")}>{t("admin.help")}</HelpHint>
          </span>
          {newButton}
        </div>
      </div>

      {users.isPending ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : users.isError ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t("admin.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void users.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : all.length === 0 ? (
        <EmptyState icon={IllustrationUsers} title={t("admin.empty")} action={newButton} />
      ) : (
        <>
          <FilterBar
            filters={
              <FilterPills
                legend={t("admin.filter.legend")}
                name="user-filter"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "all", label: t("admin.filter.all"), count: all.length },
                  {
                    value: "admins",
                    label: t("admin.filter.admins"),
                    count: all.filter((user) => user.role === "ADMIN").length,
                  },
                  {
                    value: "disabled",
                    label: t("admin.filter.disabled"),
                    dot: "bg-fg-subtle",
                    count: all.filter((user) => !user.enabled).length,
                  },
                ]}
              />
            }
          >
            <SearchInput
              value={query}
              onChange={setQuery}
              label={t("admin.search")}
              className="min-w-0 flex-1 md:w-64 md:flex-none"
            />
          </FilterBar>

          {visible.length === 0 ? (
            <EmptyState icon={IllustrationSearch} title={t("admin.noResults")} />
          ) : (
            <div className="min-w-0 overflow-hidden rounded-2xl bg-surface shadow-card">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead className="border-b border-line">
                    <tr className="text-left text-xs text-fg-subtle">
                      <th scope="col" className="py-3 pr-4 pl-5 font-medium">
                        {t("admin.columns.user")}
                      </th>
                      <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">
                        {t("admin.columns.email")}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t("admin.columns.role")}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t("admin.columns.status")}
                      </th>
                      <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">
                        {t("admin.columns.since")}
                      </th>
                      <th scope="col" className="w-14 py-3 pr-5">
                        <span className="sr-only">{t("admin.columns.actions")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visible.map((user) => {
                      const self = user.id === me.id;
                      return (
                        <tr
                          key={user.id}
                          className={cn(
                            "transition-colors hover:bg-subtle/50",
                            !user.enabled && "text-fg-muted",
                          )}
                        >
                          {/* The cell's text is the name below the avatar; the rule misses it. */}
                          {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label */}
                          <td className="py-3 pr-4 pl-5">
                            <span className="flex items-center gap-3">
                              <span
                                aria-hidden
                                className={cn(
                                  "grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold",
                                  user.enabled ? "bg-fg text-canvas" : "bg-subtle text-fg-subtle",
                                )}
                              >
                                {initials(user.name)}
                              </span>
                              <span className="flex min-w-0 flex-col">
                                <span className="flex items-center gap-2">
                                  <span className="truncate font-medium text-fg">{user.name}</span>
                                  {self && <Badge>{t("admin.you")}</Badge>}
                                </span>
                                <span className="truncate font-mono text-xs text-fg-subtle">
                                  @{user.username}
                                </span>
                              </span>
                            </span>
                          </td>
                          <td className="hidden max-w-60 truncate px-4 py-3 text-fg-muted md:table-cell">
                            {user.email}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={user.role === "ADMIN" ? "brand" : "neutral"}>
                              {t(`account.roles.${user.role}`)}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-2 whitespace-nowrap">
                              <span
                                aria-hidden
                                className={cn(
                                  "size-1.5 rounded-full",
                                  user.enabled ? "bg-success" : "bg-fg-subtle",
                                )}
                              />
                              {user.enabled ? t("admin.status.active") : t("admin.status.disabled")}
                            </span>
                          </td>
                          <td className="hidden px-4 py-3 whitespace-nowrap text-fg-muted lg:table-cell">
                            {DATE.format(new Date(user.createdAt))}
                          </td>
                          <td className="py-3 pr-5 text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger
                                aria-label={t("admin.actions", { name: user.name })}
                                className="grid size-8 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle"
                              >
                                <IconMore className="size-5" aria-hidden />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  icon={<IconEdit />}
                                  onSelect={() => setOpen({ intent: "edit", user })}
                                >
                                  {t("admin.edit")}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  icon={<IconKey />}
                                  onSelect={() => setOpen({ intent: "password", user })}
                                >
                                  {t("admin.resetPassword")}
                                </DropdownMenuItem>
                                {!self && (
                                  <DropdownMenuItem
                                    icon={user.enabled ? <IconPause /> : <IconPlay />}
                                    onSelect={() => toggle(user)}
                                  >
                                    {user.enabled ? t("admin.disable") : t("admin.enable")}
                                  </DropdownMenuItem>
                                )}
                                {!self && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      tone="danger"
                                      icon={<IconDelete />}
                                      onSelect={() => setOpen({ intent: "delete", user })}
                                    >
                                      {t("admin.delete")}
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <Dialog
        open={open?.intent === "new" || open?.intent === "edit"}
        onOpenChange={(next) => !next && close()}
      >
        {open?.intent === "new" && <UserDialog onDone={close} />}
        {open?.intent === "edit" && (
          <UserDialog key={open.user.id} user={open.user} onDone={close} />
        )}
      </Dialog>

      <Dialog open={open?.intent === "password"} onOpenChange={(next) => !next && close()}>
        {open?.intent === "password" && <ResetPasswordDialog user={open.user} onDone={close} />}
      </Dialog>

      <Dialog open={open?.intent === "delete"} onOpenChange={(next) => !next && close()}>
        {open?.intent === "delete" && (
          <DialogContent
            title={t("admin.confirmDelete.title", { name: open.user.name })}
            description={t("admin.confirmDelete.description")}
            footer={
              <>
                <DialogClose asChild>
                  <Button variant="secondary">{t("common.cancel")}</Button>
                </DialogClose>
                <Button
                  variant="danger"
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate(open.user.id, {
                      onSuccess: () => {
                        toast.success(t("admin.toasts.deleted"), open.user.name);
                        close();
                      },
                      onError: failed,
                    })
                  }
                >
                  {t("admin.delete")}
                </Button>
              </>
            }
          />
        )}
      </Dialog>
    </div>
  );
}
