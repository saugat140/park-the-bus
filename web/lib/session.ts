const STORAGE_KEY = "ptb-session-id";

export function getOrCreateSessionId(): string {
  if (typeof window === "undefined") {
    throw new Error("Session id is only available in the browser.");
  }

  const existing = window.localStorage.getItem(STORAGE_KEY);
  if (existing) return existing;

  const created = crypto.randomUUID();
  window.localStorage.setItem(STORAGE_KEY, created);
  return created;
}
