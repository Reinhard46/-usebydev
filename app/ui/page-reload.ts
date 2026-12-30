// Show the skeleton before the workspace paints, including on a browser reload.
export const showPageReloadScript = String.raw`(() => {
  const root = document.documentElement;
  const path = location.pathname;
  if (path === "/" || /^\/(about|help|login|register|forgot-password|reset-password|verify-email|two-factor)\/?$/.test(path) || path.startsWith("/legal/")) return;
  const navigation = performance.getEntriesByType("navigation")[0];
  const minimum = navigation?.type === "reload" ? 350 : 0;
  const started = performance.now();
  root.dataset.pageReloading = path.startsWith("/settings/") ? "settings"
    : /^\/projects\/[^/]+\/?$/.test(path) ? "project"
    : /^\/build\/?$/.test(path) ? "build" : "simple";
  const observer = new MutationObserver(finishWhenReady);

  // Restore the workspace even if a resource stalls and prevents the load event.
  const deadline = window.setTimeout(finish, 5000);
  function finish() {
    observer.disconnect();
    window.clearTimeout(deadline);
    delete root.dataset.pageReloading;
  }

  function finishWhenReady() {
    if (!document.querySelector("[data-page-reload-pending]")) finish();
  }

  window.addEventListener("load", () => {
    window.setTimeout(() => {
      if (!root.hasAttribute("data-page-reloading")) return;
      observer.observe(document.body, {
        subtree: true, childList: true, attributes: true, attributeFilter: ["data-page-reload-pending"]
      });
      finishWhenReady();
    }, Math.max(0, minimum - (performance.now() - started)));
  }, { once: true });
})();`;
