import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { sessionQueryKey } from "@/features/auth/api";
import { api, request, type Schemas } from "@/lib/api/client";

export type AccessToken = Schemas["AccessTokenResponse"];
export type AccessTokenRequest = Schemas["AccessTokenRequest"];

const tokensKey = ["account", "tokens"] as const;

/** Changes the signed-in user's name and email; the session shows the new ones at once. */
export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["ProfileUpdateRequest"]) => request(api.PUT("/api/me", { body })),
    onSuccess: (user) => queryClient.setQueryData(sessionQueryKey, user),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: Schemas["PasswordChangeRequest"]) =>
      request(api.PUT("/api/me/password", { body })),
  });
}

export function useTokens() {
  return useQuery({
    queryKey: tokensKey,
    queryFn: () => request(api.GET("/api/me/tokens")),
  });
}

export function useCreateToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AccessTokenRequest) => request(api.POST("/api/me/tokens", { body })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tokensKey }),
  });
}

export function useRevokeToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(api.DELETE("/api/me/tokens/{id}", { params: { path: { id } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tokensKey }),
  });
}

/** How strong a password looks, from 0 (too weak to accept) to 4. */
export function passwordStrength(password: string): number {
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return 0;
  let score = 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}
