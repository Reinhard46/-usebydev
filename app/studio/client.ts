import { Issue } from "./model";

export async function call<T>(user: string, action: string, body: object = {}, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/studio", {
    method: "POST", cache: "no-store", signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000),
    headers: { "Content-Type": "application/json", "X-Workspace-Account": encodeURIComponent(user) },
    body: JSON.stringify({ ...body, action }),
  });
  const result = await response.json();
  if (!response.ok) throw new Issue(result.error || "Please retry.", response.status);
  return result;
}
export function failure(error: unknown) {
  if (error instanceof Issue) return error.message;
  if (error instanceof DOMException && error.name === "QuotaExceededError")
    return "Browser storage is full. Free some space before retrying.";
  return "Couldn’t complete that request. Check your connection and try again.";
}
