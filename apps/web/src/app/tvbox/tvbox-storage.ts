export const TVBOX_SUBSCRIPTION_STORAGE_KEY = 'iptvnator:tvbox-subscription';
export const TVBOX_SITE_STORAGE_KEY = 'iptvnator:tvbox-site';

/** Device-local TVBox preferences; never contains provider payloads. */
export function readTvboxSubscription(): string {
    try {
        return localStorage.getItem(TVBOX_SUBSCRIPTION_STORAGE_KEY) ?? '';
    } catch {
        return '';
    }
}

export function saveTvboxSubscription(url: string): void {
    try {
        localStorage.setItem(TVBOX_SUBSCRIPTION_STORAGE_KEY, url);
    } catch {
        // Private modes must not prevent viewing for this session.
    }
}

export function readTvboxSite(): string {
    try {
        return localStorage.getItem(TVBOX_SITE_STORAGE_KEY) ?? '';
    } catch {
        return '';
    }
}

export function saveTvboxSite(key: string): void {
    try {
        localStorage.setItem(TVBOX_SITE_STORAGE_KEY, key);
    } catch {
        // Same as above: a preference is not worth failing the page.
    }
}
