import { DEFAULT_SETTINGS, type HistoryItem, type Settings } from "./types";

const SETTINGS_KEY = "codeclair_settings";
const HISTORY_KEY = "codeclair_history";
const ANONYMOUS_ID_KEY = "codeclair_anonymous_id";

export async function getSettings(): Promise<Settings> {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  const saved = result[SETTINGS_KEY] as Partial<Settings> | undefined;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    domainCodes: saved?.domainCodes ?? {},
    globalCodes: saved?.globalCodes ?? []
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
}

export async function getHistory(): Promise<HistoryItem[]> {
  const result = await chrome.storage.local.get(HISTORY_KEY);
  return (result[HISTORY_KEY] as HistoryItem[] | undefined) ?? [];
}

export async function addHistory(item: HistoryItem): Promise<void> {
  const history = await getHistory();
  await chrome.storage.local.set({ [HISTORY_KEY]: [item, ...history].slice(0, 50) });
}

export async function clearHistory(): Promise<void> {
  await chrome.storage.local.remove(HISTORY_KEY);
}

export async function getAnonymousId(): Promise<string> {
  const result = await chrome.storage.local.get(ANONYMOUS_ID_KEY);
  const existing = result[ANONYMOUS_ID_KEY] as string | undefined;
  if (existing) return existing;
  const id = crypto.randomUUID();
  await chrome.storage.local.set({ [ANONYMOUS_ID_KEY]: id });
  return id;
}
