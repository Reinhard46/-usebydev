type ReplyBlock =
  | { type: "paragraph" | "heading" | "code"; text: string }
  | { type: "bullets" | "steps"; items: string[]; start: number };

// Older replies used decorative emoji and bold numbered labels for suggestions.
// Leave the stored text, actual step numbers and inline symbols untouched.
const suggestion = /^(?:\*\*)?\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D]*\s*(?:\*\*)?\d+[.)]\s+(.+?)\s+[—–-]\s+(.+)$/u;
const section = /^(?:what changed|checks|needs attention|next steps|suggestions|recommendations|build order):?$/i;

export function replyBlocks(text: string): ReplyBlock[] {
  const blocks: ReplyBlock[] = [];
  let paragraph: string[] = [];
  let code: string[] | undefined;
  function flush() {
    if (paragraph.length) blocks.push({ type: "paragraph", text: paragraph.join("\n") });
    paragraph = [];
  }

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (code ? line === "```" : /^```[^`]*$/.test(line)) {
      flush();
      if (code) {
        blocks.push({ type: "code", text: code.join("\n") });
        code = undefined;
      } else code = [];
      continue;
    }
    if (code) { code.push(raw); continue; }
    if (!line) { flush(); continue; }

    const heading = line.match(/^#{1,6}\s+(.+)$/) ?? line.match(/^\*\*([^*]+)\*\*:?$/);
    if (heading || section.test(line)) {
      flush();
      blocks.push({ type: "heading", text: heading?.[1] ?? line });
      continue;
    }

    const legacy = line.match(suggestion);
    const bullet = line.match(/^[-*•+]\s+(.+)$/);
    const step = line.match(/^(\d{1,4})[.)]\s+(.+)$/);
    const item = legacy
      ? legacy[1].replace(/^\*\*|\*\*$/g, "") + " — " + legacy[2]
      : bullet?.[1] ?? step?.[2];
    if (item) {
      flush();
      const type = step ? "steps" : "bullets";
      const start = step ? Number(step[1]) : 1;
      const last = blocks.at(-1);
      if (last?.type === type && (!step || start === last.start + last.items.length)) {
        last.items.push(item);
      } else {
        blocks.push({ type, items: [item], start });
      }
      continue;
    }
    paragraph.push(raw);
  }
  flush();
  if (code) blocks.push({ type: "code", text: code.join("\n") });
  return blocks;
}
