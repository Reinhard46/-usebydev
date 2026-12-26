// Progress events never carry partially generated code or provider payloads.
export type Stage = "accepted" | "writing" | "checking";
export type Progress = (stage: Stage, size?: number) => void;

export async function providerStream(response: Response, progress: Progress) {
  if (!response.body) throw new Error();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "", size = 0, sent = -1024;
  try {
    while (true) {
      const {done,value} = await reader.read();
      buffer += value ?? "";
      if (buffer.length > 1024 * 1024) throw new Error();
      const lines = buffer.split(/\r?\n/);
      buffer = done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        const event = JSON.parse(data);
        if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
          size += event.delta.length;
          if (size - sent >= 512) {
            sent = size;
            progress("writing", size);
          }
        }
        if (event.type === "response.completed" || event.type === "response.incomplete") {
          return event.response;
        }
        if (event.type === "error" || event.type === "response.failed") throw new Error();
      }
      if (done) throw new Error();
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export function streamBuild(run: (progress: Progress, signal: AbortSignal) => Promise<Response>) {
  const controller = new AbortController();
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(target) {
      function send(value: object) {
        if (!controller.signal.aborted) target.enqueue(encoder.encode(JSON.stringify(value) + "\n"));
      }
      // Some reverse proxies expire quiet connections while the model is thinking.
      // Repeat only the last observed stage. Never advance progress on a timer.
      let last: { stage: Stage; size?: number } | undefined;
      const heartbeat = setInterval(() => { if (last) send(last); }, 10_000);
      try {
        const response = await run((stage, size) => {
          last = { stage, size };
          send(last);
        }, controller.signal);
        send({status:response.status, result:await response.json()});
      } catch {
        send({status:503, result:{error:"Build interrupted. Please try again."}});
      } finally {
        clearInterval(heartbeat);
        if (!controller.signal.aborted) target.close();
      }
    },
    cancel() { controller.abort(); },
  });
  return new Response(body, {headers:{
    "Content-Type":"application/x-ndjson", "Cache-Control":"no-store, no-transform", "X-Accel-Buffering":"no",
  }});
}
