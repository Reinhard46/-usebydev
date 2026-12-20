// Shared by the owner form and the server. Only the provider can verify a key.
export function openAIKeyError(input: string, ownerPassword?: string) {
  const key = input.trim();
  if (!key) return "Paste your OpenAI API key first.";
  if (key === ownerPassword?.trim()) return "Use a separate OpenAI API key here.";
  if (!/^sk-[!-~]{9,1021}$/.test(key)) {
    return "Paste an OpenAI API key starting with sk-.";
  }
  return "";
}
