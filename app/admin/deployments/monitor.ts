import { accountConfig } from "../../auth/config";
import { workspaceDatabase } from "../../auth/server";
import { initialize } from "../../studio/database";
import { checkNext, probe } from "./health";

function origin() {
  const config = accountConfig();
  if (!config || (!config.local && process.env.NODE_ENV !== "production")) return;
  return config.baseURL;
}

// Resolve the destination exclusively from the app's configured origin, never the request.
export async function monitor(release?: number) {
  try {
    const url = origin();
    if (!url) return;
    const store = await workspaceDatabase();
    if (!store) return;
    const db = initialize(store);
    const check = () => checkNext(db, item => probe(item, url), Date.now(), release);
    if (release !== undefined) { await check(); return; }
    // Limit work per tick and concurrent requests, including after a restart.
    await Promise.all(Array.from({ length: 3 }, async () => {
      for (let i = 0; i < 8; i++) if (!await check()) break;
    }));
  } catch { /* The durable due time allows the next tick to resume after a storage outage. */ }
}

export function startMonitor() {
  if (!origin()) return;
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try { await monitor(); } finally { running = false; }
  }, 15_000);
  timer.unref();
}
