export async function readBriefText(file: File) {
  if (!/\.(txt|md)$/i.test(file.name) && !["text/plain", "text/markdown"].includes(file.type)) {
    throw new Error("Choose a .txt or .md file.");
  }

  try {
    return await file.slice(0, 16_000).text();
  } catch {
    throw new Error("The file could not be read.");
  }
}
