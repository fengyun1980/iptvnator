import { Language, normalizeAppLanguage } from '@iptvnator/shared/interfaces';

export const PREFERRED_LANGUAGE_STORAGE_KEY = 'iptvnator:preferred-language';

/** First-run display language for this build. */
export const DEFAULT_APP_LANGUAGE = Language.CHINESE;

/** Read the saved hint before IndexedDB settings are available. */
export function getInitialLanguage(): Language {
    try {
        const stored = localStorage.getItem(PREFERRED_LANGUAGE_STORAGE_KEY);
        return stored ? normalizeAppLanguage(stored) : DEFAULT_APP_LANGUAGE;
    } catch {
        return DEFAULT_APP_LANGUAGE;
    }
}

/** Mirror saved UI choices for the next cold start, including legacy aliases. */
export function rememberLanguage(language: Language): void {
    try {
        localStorage.setItem(PREFERRED_LANGUAGE_STORAGE_KEY, language);
    } catch {
        // Quota and privacy modes must not prevent a language switch.
    }
}
