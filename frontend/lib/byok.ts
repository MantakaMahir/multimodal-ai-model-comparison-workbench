/** Session-scoped bring-your-own-key helpers. */

export interface UserApiKeys {
  openai: string;
  gemini: string;
}

const OPENAI_KEY_STORAGE = "multimodal-chatbot.openai-key";
const GEMINI_KEY_STORAGE = "multimodal-chatbot.gemini-key";

/** Load request-scoped provider keys for the current browser tab session. */
export function loadSessionApiKeys(): UserApiKeys {
  if (typeof window === "undefined") {
    return { openai: "", gemini: "" };
  }

  return {
    openai: window.sessionStorage.getItem(OPENAI_KEY_STORAGE) || "",
    gemini: window.sessionStorage.getItem(GEMINI_KEY_STORAGE) || "",
  };
}

/** Persist request-scoped provider keys for the current browser tab session only. */
export function persistSessionApiKeys(apiKeys: UserApiKeys): void {
  if (typeof window === "undefined") {
    return;
  }

  if (apiKeys.openai) {
    window.sessionStorage.setItem(OPENAI_KEY_STORAGE, apiKeys.openai);
  } else {
    window.sessionStorage.removeItem(OPENAI_KEY_STORAGE);
  }

  if (apiKeys.gemini) {
    window.sessionStorage.setItem(GEMINI_KEY_STORAGE, apiKeys.gemini);
  } else {
    window.sessionStorage.removeItem(GEMINI_KEY_STORAGE);
  }
}
