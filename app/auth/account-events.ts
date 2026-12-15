// Reuse this tab's channel so only other tabs receive its invalidations.
// Never put profile details, credentials or account identifiers in browser storage.
let channel: BroadcastChannel | undefined;

export function accountChannel() {
  try { return channel ??= new BroadcastChannel("usebydev.account"); }
  catch { return undefined; }
}

export function notifyAccountTabs(kind: "identity" | "profile" | "security" | "sessions") {
  const broadcast = accountChannel();
  if (broadcast) broadcast.postMessage(kind);
  else {
    try { localStorage.setItem("usebydev.account-event", kind + ":" + Date.now()); } catch { /* Optional tab sync. */ }
  }
}
