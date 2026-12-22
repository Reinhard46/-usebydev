import { accountConfig } from "../auth/config";
import { workspaceDatabase } from "../auth/server";
import { githubConfig as configured } from "./connection";
import { registration } from "./registration";

export async function githubConfig() {
  const existing = configured();
  if (existing) return existing;
  const db = await workspaceDatabase();
  const record = db && registration(db);
  if (record && record.origin === accountConfig()?.baseURL) return configured(record);
}
