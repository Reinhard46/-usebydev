// Run as the footer is parsed. Browser scroll restoration uses the height of
// this first layout, before React takes over. Leave the scroll position native.
export const restorePublicView = String.raw`(() => {
  const saved = history.state?.useByDevView;
  const details = Array.from(document.querySelectorAll("#top main details"));
  const groups = Array.from(document.querySelectorAll("#top footer button[aria-controls]"));
  const first = document.querySelector("#faq details");
  if (first) first.open = matchMedia("(min-width: 801px)").matches;
  function revealTopic() {
    const help = document.getElementById(location.hash.slice(1));
    if (help?.matches("details[data-help-topic]")) help.open = true;
  }
  if (!saved) revealTopic();
  window.addEventListener("hashchange", revealTopic);

  if (saved) {
    details.forEach((item, i) => {
      if (typeof saved.details?.[i] === "boolean") item.open = saved.details[i];
    });
    groups.forEach(button => {
      if (saved.groups?.[button.getAttribute("aria-controls")] === true)
        button.setAttribute("aria-expanded", "true");
    });
  }

  // Store only disclosure flags on this history entry, never form contents.
  window.addEventListener("pagehide", () => {
    const useByDevView = {
      details: details.map(item => item.open),
      groups: Object.fromEntries(groups.map(button => [
        button.getAttribute("aria-controls"), button.getAttribute("aria-expanded") === "true"
      ])),
    };
    try {
      history.replaceState({ ...history.state, useByDevView }, "");
    } catch { /* Some browsers lock the entry as the page is leaving. */ }
  });
})();`;
