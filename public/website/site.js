const website = document.querySelector(".project-demo-site");
const bookingPanel = website?.querySelector(".preview-booking-panel");
const status = website?.querySelector(".preview-site-selection");
let choice = "";

function selectButton(button, selector) {
  for (const item of website.querySelectorAll(selector)) {
    item.setAttribute("aria-pressed", String(item === button));
  }
}

website?.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("button");
  if (!button) return;

  const { websiteJump, websiteChoice, websiteTime } = button.dataset;
  if (websiteJump) {
    const section = document.getElementById(websiteJump);
    section?.scrollIntoView({ block: "start" });
    section?.focus({ preventScroll: true });
  }

  if (websiteChoice && choice !== websiteChoice) {
    choice = websiteChoice;
    selectButton(button, "[data-website-choice]");
    selectButton(null, "[data-website-time]");
    if (bookingPanel) bookingPanel.hidden = false;
    if (status) {
      status.hidden = false;
      status.textContent = `${choice} selected.`;
    }
  }

  if (websiteTime && choice) {
    selectButton(button, "[data-website-time]");
    if (status) status.textContent = `Selected ${choice} at ${websiteTime}`;
  }
});
