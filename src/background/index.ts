import { DEFAULT_SETTINGS } from "../shared/types";

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const { codeclair_settings: settings } = await chrome.storage.local.get("codeclair_settings");
  if (!settings) {
    await chrome.storage.local.set({ codeclair_settings: DEFAULT_SETTINGS });
  }

  if (reason === "install") {
    await chrome.runtime.openOptionsPage();
  }
});

chrome.runtime.onMessage.addListener((message: { type?: string }) => {
  if (message.type === "CODECLAIR_OPEN_OPTIONS") {
    void chrome.runtime.openOptionsPage();
  }
});
