import type { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api";
import { loadSession, observeSession } from "./session";

export const sessionQuery = {
  queryKey: ["auth", "me"], networkMode: "always" as const, retry: false,
  queryFn: ({ signal }: { signal: AbortSignal }) => loadSession(signal),
};

export function bindSessionCache(client: QueryClient) {
  return observeSession((session, clear) => {
    if (clear) client.clear();
    client.setQueryData(sessionQuery.queryKey, session);
    if (session.syncing) void client.fetchQuery({ ...sessionQuery, staleTime: 0 }).catch(() => {});
    else if (!clear) void client.invalidateQueries({ predicate: q => q.queryKey[0] === "workspace" &&
      q.state.fetchStatus === "idle" && q.state.error instanceof ApiError && q.state.error.status === 401 });
  });
}
