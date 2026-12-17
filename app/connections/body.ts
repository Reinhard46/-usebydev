import { Problem } from "./store";

export async function readBytes(request: Request, limit: number) {
  if (!request.body || Number(request.headers.get("content-length")) > limit) throw new Problem("Invalid body size.",413);
  const reader = request.body.getReader();
  const parts: Buffer[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Problem("Request too large.",413);
    }
    parts.push(Buffer.from(value));
  }
  return Buffer.concat(parts);
}
