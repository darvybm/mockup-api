import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type User = Schemas["UserResponse"];
export type UserCreate = Schemas["UserCreateRequest"];
export type UserUpdate = Schemas["UserUpdateRequest"];

const usersKey = ["admin", "users"] as const;

/** Every account, for the administrator; filtered on the page, which keeps it quick. */
export function useUsers() {
  return useQuery({
    queryKey: usersKey,
    queryFn: () =>
      request(api.GET("/api/admin/users", { params: { query: { page: 0, size: 200 } } })),
  });
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: usersKey });
}

export function useCreateUser() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: UserCreate) => request(api.POST("/api/admin/users", { body })),
    onSuccess: refresh,
  });
}

export function useUpdateUser() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UserUpdate }) =>
      request(api.PUT("/api/admin/users/{id}", { params: { path: { id } }, body })),
    onSuccess: refresh,
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: ({ id, newPassword }: { id: string; newPassword: string }) =>
      request(
        api.PUT("/api/admin/users/{id}/password", {
          params: { path: { id } },
          body: { newPassword },
        }),
      ),
  });
}

export function useDeleteUser() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) =>
      request(api.DELETE("/api/admin/users/{id}", { params: { path: { id } } })),
    onSuccess: refresh,
  });
}

const LETTERS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const pick = (from: string, value: number) => from[value % from.length] ?? from.charAt(0);

/**
 * A password to hand over: 14 characters without look-alikes (0/O, 1/l), always with letters
 * and digits, as the server asks.
 */
export function generatePassword(): string {
  const values = new Uint32Array(16);
  crypto.getRandomValues(values);
  const pool = LETTERS + DIGITS;
  const chars = [
    pick(LETTERS, values[0] ?? 0),
    pick(DIGITS, values[1] ?? 0),
    ...Array.from({ length: 12 }, (_, index) => pick(pool, values[index + 2] ?? 0)),
  ];
  // The guaranteed letter and digit go to random places, not always first.
  for (let index = chars.length - 1; index > 0; index -= 1) {
    const other = (values[(index + 2) % values.length] ?? 0) % (index + 1);
    [chars[index], chars[other]] = [chars[other] ?? "", chars[index] ?? ""];
  }
  return chars.join("");
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
