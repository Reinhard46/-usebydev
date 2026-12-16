export type ProjectAccess = "checking" | "guest" | "account" | "unavailable";

// A guest refresh can look identical to the first check. Only keep guest
// storage mounted when the previous check actually confirmed a guest.
export function projectAccess(previous: ProjectAccess, session: {
  isPending: boolean;
  isRefetching: boolean;
  error: unknown;
  data: { user: { id: string } } | null;
}): ProjectAccess {
  if (session.error || (previous === "unavailable" && session.isRefetching)) return "unavailable";
  if (session.data?.user.id) return "account";
  if (!session.isPending) return "guest";
  if (previous === "guest") return "guest";
  return previous === "checking" ? "checking" : "unavailable";
}
