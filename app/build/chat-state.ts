export type ChatMode = "ask" | "plan" | "build";

// Only restore recognised modes. Restoration never sends a request.
export function readMode(value: unknown): ChatMode | undefined {
  return value === "ask" || value === "build" || value === "plan" ? value : undefined;
}
