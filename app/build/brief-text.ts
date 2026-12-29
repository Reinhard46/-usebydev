export const briefLimit = 4000;

export function joinBrief(current: string, addition: string) {
  return [current, addition].filter(Boolean).join("\n\n");
}

// A pause in dictation continues the sentence. Keep intentional whitespace in the draft.
export function joinDictation(current: string, transcript: string) {
  const words = transcript.trim();
  if (!words) return current;
  const space = current && !/[\s([{“‘]$/.test(current) && !/^[.,!?;:%…)\]}”’]/.test(words);
  return current + (space ? " " : "") + words;
}

export async function readBriefText(file: File) {
  if (!/\.(txt|md)$/i.test(file.name) && !["text/plain", "text/markdown"].includes(file.type)) {
    throw new Error("Choose a .txt or .md file.");
  }
  // Four UTF-8 bytes per character already covers every brief that can fit.
  if (file.size > 4 * briefLimit) throw new Error("File too long. Split it into parts of up to 4,000 characters.");
  let text: string;
  try {
    text = (await file.text()).replace(/\r\n?/g, "\n");
  } catch {
    throw new Error("The file could not be read.");
  }
  if (!text.trim()) throw new Error("The file is empty. Choose a file with some text.");
  if (text.length > briefLimit) {
    throw new Error(`This file has ${text.length.toLocaleString()} characters. Split it into parts of up to 4,000. Your draft is unchanged.`);
  }
  return text;
}
