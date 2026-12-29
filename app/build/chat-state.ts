export type ChatMode = "ask" | "plan" | "build";

// Only restore recognised modes. Restoration never sends a request.
export function readMode(value: unknown): ChatMode | undefined {
  return value === "ask" || value === "build" || value === "plan" ? value : undefined;
}

export function readInterrupted(value: string | null) {
  if (!value) return;
  try {
    const record = JSON.parse(value);
    const mode = readMode(record?.mode);
    if (!mode || typeof record.prompt !== "string" || !record.prompt.trim() || record.prompt.length > 4000) return;
    return { prompt: record.prompt as string, mode, photo: record.photo === true, ...(record.selection === true && { selection: true }) };
  } catch { return; }
}

export function matchesText(query: string, parts: string[]) {
  const text = parts.join(" ").toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => text.includes(word));
}
