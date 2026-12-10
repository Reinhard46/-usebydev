type LegalSection = { id: string; title: string; blocks: string[] };

const markdownHeading = /^#{1,6}\s+(.+?)\s*#*$/;
const numberedHeading = /^\d+[.)]\s+\S.{0,130}$/;

export function legalSections(text: string): LegalSection[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const sections: LegalSection[] = [];
  let title = "";
  let body: string[] = [];

  function finishSection() {
    const blocks = body.join("\n").trim().split(/\n[ \t]*\n+/).filter(Boolean);
    if (title || blocks.length) {
      sections.push({ id: `section-${sections.length + 1}`, title: title || "Overview", blocks });
    }
    body = [];
  }

  for (const [index, line] of lines.entries()) {
    const trimmed = line.trim();
    const explicitHeading = markdownHeading.exec(trimmed)?.[1];
    // In plain text a numbered heading sits on its own line between paragraphs.
    const standaloneHeading = numberedHeading.test(trimmed)
      && !lines[index - 1]?.trim() && !lines[index + 1]?.trim();
    if (explicitHeading || standaloneHeading) {
      finishSection();
      title = explicitHeading ?? trimmed;
    } else {
      body.push(line);
    }
  }

  finishSection();
  return sections;
}
