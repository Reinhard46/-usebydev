export type PreviewReport = { images: number; pending: number; links: number; buttons: number; overflow: number };
export type LayoutChecks = { mobile: PreviewReport; desktop: PreviewReport };
export type PreviewRetry = "image" | "load";
export type Verification = { checks?: LayoutChecks; retry?: PreviewRetry };

export function readReport(data: unknown): PreviewReport | undefined {
  if (!data || typeof data !== "object") return;
  const { type, images, pending, links, buttons, overflow } = data as PreviewReport & { type?: string };
  if (type === "usebydev-preview-report" &&
      [images, pending, links, buttons, overflow].every(n => Number.isSafeInteger(n) && n >= 0))
    return { images, pending, links, buttons, overflow };
}

export const previewWidths = { mobile: 390, desktop: 1280 } as const;

// Hidden editor panes have no width. These inert frames measure the actual document
// at two stable sizes regardless of which pane or device the customer is using.
function measure(source: string, width: number, signal: AbortSignal) {
  return new Promise<PreviewReport>((resolve, reject) => {
    signal.throwIfAborted();
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.referrerPolicy = "no-referrer";
    frame.inert = true;
    frame.tabIndex = -1;
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = `position:fixed;top:0;left:-10000px;visibility:hidden;border:0;width:${width}px;height:844px;pointer-events:none`;
    // Offscreen frames may finish loading before the first measurable layout.
    // Wait for an actual report. The owner aborts stalled checks and stale revisions.
    let poll: number | undefined;
    frame.onload = () => {
      if (signal.aborted || poll !== undefined) return;
      const ask = () => frame.contentWindow?.postMessage({ type: "usebydev-request-report" }, "*");
      poll = window.setInterval(ask, 180);
      ask();
    };
    function cleanup() {
      window.clearInterval(poll);
      frame.onload = null;
      signal.removeEventListener("abort", cancel);
      window.removeEventListener("message", receive);
      frame.remove();
    }
    function cancel() {
      cleanup();
      reject(signal.reason);
    }
    function receive(event: MessageEvent) {
      if (!frame.contentWindow || event.source !== frame.contentWindow) return;
      const report = readReport(event.data);
      if (!report || report.pending) return;
      cleanup();
      resolve(report);
    }
    signal.addEventListener("abort", cancel, { once: true });
    window.addEventListener("message", receive);
    frame.srcdoc = source;
    document.body.appendChild(frame);
  });
}

export async function verifyLayouts(source: string, signal: AbortSignal): Promise<LayoutChecks> {
  const [mobile, desktop] = await Promise.all([
    measure(source, previewWidths.mobile, signal),
    measure(source, previewWidths.desktop, signal),
  ]);
  return { mobile, desktop };
}
