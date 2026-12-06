import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/lib/api/api-error";
import { api, request, type Schemas } from "@/lib/api/client";

export type User = Schemas["UserResponse"];
export type LoginRequest = Schemas["LoginRequest"];

export const sessionQueryKey = ["session"] as const;

/** The signed-in user, or `null` when there is no session. */
async function fetchSession(): Promise<User | null> {
  try {
    return await request(api.GET("/api/me"));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export const sessionQueryOptions = queryOptions({
  queryKey: sessionQueryKey,
  queryFn: fetchSession,
  // The session only changes through sign-in, sign-out or an "unauthorized" answer, all of which
  // update this cache entry directly.
  staleTime: Number.POSITIVE_INFINITY,
});

export function useSession() {
  return useQuery(sessionQueryOptions);
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (credentials: LoginRequest) =>
      request(api.POST("/api/auth/login", { body: credentials })),
    onSuccess: (user) => {
      queryClient.setQueryData(sessionQueryKey, user);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => request(api.POST("/api/auth/logout")),
    // Even if the call fails, nothing cached for the previous user should stay visible.
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(sessionQueryKey, null);
    },
  });
}
