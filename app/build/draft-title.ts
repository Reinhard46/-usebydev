// Keep the prompt intact. Only the suggested display name is shortened.
export function suggestProjectName(brief: string) {
  const first = brief.trim().split(/[.!?](?:\s|$)|[\r\n]/, 1)[0].replace(/\s+/g, " ");
  const named = first.match(/\b(?:named|called|titled)\s+["“]?([^"”,:;]+)|\bfor\s+(\p{Lu}[^,:;]*)/u);
  const subject = (named?.[1] || named?.[2] || first)
    .replace(/^(?:please )?(?:build|make|design|create|develop)(?: me)? (?:an? |the )?/i, "")
    .split(/ (?:with|using|including|that|featuring) /i, 1)[0].trim();
  const short = subject.split(" ").slice(0, 7).join(" ");
  if (!short) return "Untitled project";
  const title = short[0].toUpperCase() + short.slice(1);
  return title.length > 54 ? title.slice(0, 51).trimEnd() + "…" : title;
}

// Legacy drafts are plain text. Save a custom name and the text in one write.
const marker = "\u001eusebydev:draft:";
export function encodeDraft(prompt: string, name: string) {
  return name || prompt.startsWith(marker) ? marker + JSON.stringify({ prompt, name }) : prompt;
}

export function decodeDraft(saved: string) {
  if (saved.startsWith(marker)) {
    try {
      const draft = JSON.parse(saved.slice(marker.length));
      if (typeof draft?.name === "string" && typeof draft.prompt === "string") {
        return { prompt: draft.prompt as string, name: (draft.name as string).slice(0, 120) };
      }
    } catch {
      // A legacy prompt may itself start with the marker. Keep the original text.
    }
  }
  return { prompt: saved, name: "" };
}
