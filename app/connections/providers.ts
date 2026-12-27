import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { connection, Problem, type Credentials } from "./store";
import { providerStream, type Progress } from "../api/build/progress";
import type { Provider } from "./types";

const origins = {
  senditto: "https://senditto.dev/api/v1",
  stripe: "https://api.stripe.com/v1",
  openai: "https://api.openai.com/v1",
};

// Never forward authorization through redirects or relay provider errors to clients.
// Only fixed messages from this class can pass through the builder API.
export class BuildProviderProblem extends Problem {}

async function call(provider: Provider, key: string, path: string, data?: object, requestId?: string, signal?: AbortSignal, progress?: Progress) {
  try {
    const response = await fetch(origins[provider] + path, {
      method: data ? "POST" : "GET", redirect: "error", cache: "no-store",
      signal: signal ?? AbortSignal.timeout(data ? 30000 : 10000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json",
        ...(requestId ? { "Idempotency-Key": requestId } : {}) },
      body: data && JSON.stringify(data),
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (signal && (response.status === 400 || response.status === 404)) {
        throw new BuildProviderProblem("OpenAI rejected this build request. Check the selected model and try a shorter brief.",502);
      }
      if (signal && response.status >= 500) {
        throw new BuildProviderProblem("OpenAI is temporarily unavailable. Retry this project in a moment.",502);
      }
      if (response.status === 401 || response.status === 403)
        throw new Problem("The provider rejected access. Check the key and its permissions.",422);
      if (response.status === 429) throw new Problem("Provider limit reached. Check your quota or retry later.",429);
      throw new Problem("The provider declined the request. Check your settings and try again.",502);
    }
    const result = progress && response.headers.get("content-type")?.includes("text/event-stream")
      ? await providerStream(response, progress) : await response.json();
    if (!result || typeof result !== "object" || result.error || result.success === false) throw new Error();
    return { result, status: response.status };
  } catch (error) {
    if (error instanceof Problem) throw error;
    if (signal?.aborted) throw new BuildProviderProblem("The build timed out. Retry with a smaller first version.",504);
    throw new Problem("Couldn’t confirm the provider response. Check its dashboard before retrying.",502);
  }
}

export function validEmail(value: string) {
  return value.length <= 254 && /^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(value);
}

function supportsChat(id: unknown): id is string {
  return typeof id === "string" && /^(gpt-(?:[4-9]|[1-9]\d+)|o[1-9])(?:[a-z0-9.]*)(?:-[a-z0-9.]+)*$/.test(id)
    && id.length < 90 && !/(audio|realtime|transcri|tts|image|search|codex|deep-research|computer-use|instruct|embedding)/.test(id);
}

export async function probe(id: Provider, value: Credentials): Promise<Credentials> {
  if (id === "openai") {
    const { result } = await call(id,value.key,"/models");
    if (!Array.isArray(result.data)) throw new Problem("Couldn’t read the model list.",502);
    const models: string[] = Array.from(new Set<string>(result.data
      .filter((item: { id?: unknown }) => supportsChat(item?.id))
      .sort((a: { created: number },b: { created: number }) => b.created - a.created)
      .map((item: { id: string }) => item.id)));
    if (!models.length) throw new Problem("No compatible chat models are available to this key.",422);
    return { ...value, models, model: value.model && models.includes(value.model) ? value.model : models[0] };
  }
  if (id === "stripe") {
    const mode = /^(?:sk|rk)_(test|live)_[A-Za-z0-9]+$/.exec(value.key)?.[1];
    if (!mode || !value.publishable || !/^pk_(test|live)_[A-Za-z0-9]+$/.test(value.publishable)
      || !value.publishable.startsWith("pk_" + mode + "_"))
      throw new Problem("Enter Stripe keys from the same mode.");
    const { result } = await call(id,value.key,"/balance");
    if (result.object !== "balance" || result.livemode !== (mode === "live"))
      throw new Problem("Stripe couldn’t verify the selected mode.",422);
    return { ...value, mode: result.livemode ? "live" : "test" };
  }
  if (!value.sender || !validEmail(value.sender)) throw new Problem("Enter a registered Senditto sender address.");
  const { result } = await call(id,value.key,"/senders");
  const senders = result.senders ?? result.data?.senders ?? result.data ?? result;
  if (!Array.isArray(senders) || !senders.some(item => {
    const email = typeof item === "string" ? item : item?.email ?? item?.address;
    return typeof email === "string" && email.toLowerCase() === value.sender!.toLowerCase();
  })) throw new Problem("Sender not found. Check the registered address and domains:read access.",422);
  return value;
}

export async function chat(value: Credentials, input: string) {
  const { result } = await call("openai",value.key,"/responses",{
    model: value.model, input, store: false, max_output_tokens: 1024,
  });
  return assistantText(result, value.key);
}

export async function deliver(value: Credentials, to: string, subject: string, text: string, requestId: string = randomUUID()) {
  if (!validEmail(to) || /[\r\n]/.test(subject)) throw new Problem("Check the recipient and subject.");
  const { result, status } = await call("senditto",value.key,"/send",{
    from: value.sender, to: [to], stream: "transactional", subject, text,
  },requestId);
  if (status !== 202 || !result.message) throw new Problem("Queue status unknown. Check Senditto before retrying.",502);
}

export function accountSender(db: DatabaseSync) {
  const value = connection(db,"senditto").value;
  return value?.delivering ? value : undefined;
}

function assistantText(result: { output?: unknown }, key: string) {
  const reply = Array.isArray(result.output) && result.output.flatMap((item: { type: string; content?: unknown[] }) =>
    item.type === "message" && Array.isArray(item.content) ? item.content : [])
    .filter((part: { type: string; text: unknown }) => part.type === "output_text" && typeof part.text === "string")
    .map((part: { text: string }) => part.text).join("\n").trim();
  if (!reply || reply.includes(key)) throw new Problem("No usable text reply. Try a different model.",502);
  return reply;
}

// Reuse the provider's fixed endpoint and the model selected in Admin.
export async function buildResponse(value: Credentials, options: object, signal: AbortSignal, progress?: Progress, measure?: (usage: unknown) => void) {
  const { result } = await call("openai",value.key,"/responses",{
    ...options, model: value.model, store: false, ...(progress && {stream:true}),
  },undefined,AbortSignal.any([signal, AbortSignal.timeout(100_000)]), progress);
  measure?.(result.usage);
  if (result.status && result.status !== "completed") {
    if (result.incomplete_details?.reason === "max_output_tokens") {
      throw new BuildProviderProblem("The model reached its output limit. Try building a smaller first version.",502);
    }
    throw new BuildProviderProblem("OpenAI returned an incomplete build. Retry with a shorter brief.",502);
  }
  return assistantText(result, value.key);
}
