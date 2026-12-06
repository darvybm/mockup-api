import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

import { sessionQueryKey } from "@/features/auth/api";
import { ApiError } from "@/lib/api/api-error";

const MAX_RETRIES = 2;

/** Client errors (4xx) will not change on retry; network failures and 5xx might. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
  // An "unauthorized" answer means the session ended (expired, signed out elsewhere, user removed).
  // Clearing the cached session sends protected pages back to the sign-in screen.
  const onError = (error: unknown) => {
    if (error instanceof ApiError && error.is("unauthorized")) {
      client.setQueryData(sessionQueryKey, null);
    }
  };

  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        staleTime: 30_000,
      },
      mutations: {
        retry: false,
      },
    },
  });

  return client;
}
