// Minimal orchestrator.
//
// Deliberately does NOT contain any autonomous polling/retry loop, page
// auto-reloading, anti-bot bypass, or email/SMTP alerting. FormFlow only acts
// when the user explicitly triggers a fill from the popup. The service worker's
// sole jobs are: (1) open the onboarding wizard on first install, and
// (2) let the popup open the dashboard/options page.

chrome.runtime.onInstalled.addListener(function (details) {
  if (details.reason === "install") {
    chrome.tabs.create({ url: chrome.runtime.getURL("ui/dashboard/dashboard.html#onboarding") });
  }
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (msg && msg.type === "FF_OPEN_DASHBOARD") {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
  }
  return false;
});
