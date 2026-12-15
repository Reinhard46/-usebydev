// Send only invalidations. Never put profile details, credentials or account identifiers in browser storage.
export function notifyAccountTabs(kind: "identity" | "profile") {
  try {
    const channel = new BroadcastChannel("usebydev.account");
    channel.postMessage(kind);
    channel.close();
  } catch {
    try { localStorage.setItem("usebydev.account-event", kind + ":" + Date.now()); } catch { /* Optional tab sync. */ }
  }
}
