export const providers = ["senditto", "openai", "stripe"] as const;
export type Provider = typeof providers[number];
export const isProvider = (id: unknown): id is Provider => providers.some(value => value === id);
export type State = {
  revision: number;
  configured: boolean;
  checked: number;
  healthy: boolean;
  signed: boolean;
  received: number;
  mode?: "test" | "live";
  models?: string[];
  model?: string;
  delivering?: boolean;
  testedMail?: boolean;
};
export type Snapshot = { providers: Record<Provider, State>; baseURL: string };
export type Result = Snapshot & { reply?: string; message?: string };
