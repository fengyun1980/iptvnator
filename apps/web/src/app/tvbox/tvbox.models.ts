/** Types and pure helpers for a TVBox (clan) JSON subscription. */

export interface TvboxLiveSource {
    readonly name?: string;
    readonly type?: number;
    readonly url: string;
    readonly epg?: string;
    readonly logo?: string;
}

export interface TvboxSite {
    readonly key?: string;
    readonly name?: string;
    readonly type?: number;
    readonly api: string;
    readonly ext?: string;
    readonly searchable?: number;
    readonly quickSearch?: number;
    readonly filterable?: number;
}

export interface TvboxSubscription {
    readonly sites: readonly TvboxSite[];
    readonly lives: readonly TvboxLiveSource[];
}

export interface CmsCategory {
    readonly type_id: string;
    readonly type_name: string;
    readonly type_pid?: string;
}

export interface CmsVod {
    readonly vod_id: string;
    readonly vod_name: string;
    readonly vod_pic?: string;
    readonly vod_remarks?: string;
    readonly vod_year?: string;
    readonly vod_area?: string;
    readonly vod_actor?: string;
    readonly vod_director?: string;
    readonly vod_content?: string;
    readonly type_name?: string;
    readonly vod_play_from?: string;
    readonly vod_play_url?: string;
}

export interface TvboxEpisode {
    readonly name: string;
    readonly url: string;
}

export interface TvboxSearchHit {
    readonly site: TvboxSite;
    readonly vod: CmsVod;
}

/** Only TVBox type 1 (JSON/苹果CMS API) sites can be read from the browser. */
export function supportedSites(
    subscription: TvboxSubscription | null
): TvboxSite[] {
    return (subscription?.sites ?? []).filter(
        (site) =>
            Number(site.type) === 1 &&
            typeof site.api === 'string' &&
            site.api.length > 0
    );
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value && typeof value === 'object'
        ? (value as Record<string, unknown>)
        : null;
}

function asString(value: unknown): string {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' && Number.isFinite(value)) {
        return String(value);
    }
    return '';
}

export function parseSubscription(raw: unknown): TvboxSubscription {
    const record = asRecord(raw);
    if (!record) return { sites: [], lives: [] };
    const sites = Array.isArray(record['sites'])
        ? record['sites']
              .map(asRecord)
              .filter((site): site is Record<string, unknown> => !!site)
              .map((site) => ({
                  key: asString(site['key']) || undefined,
                  name: asString(site['name']) || undefined,
                  type: Number(site['type'] ?? 1),
                  api: asString(site['api']),
                  ext: asString(site['ext']) || undefined,
                  searchable: Number(site['searchable'] ?? 1),
                  quickSearch: Number(site['quickSearch'] ?? 0),
                  filterable: Number(site['filterable'] ?? 0),
              }))
              .filter((site) => site.api.length > 0)
        : [];
    const lives = Array.isArray(record['lives'])
        ? record['lives']
              .map(asRecord)
              .filter((live): live is Record<string, unknown> => !!live)
              .map((live) => ({
                  name: asString(live['name']) || undefined,
                  type: Number(live['type'] ?? 0),
                  url: asString(live['url']),
                  epg: asString(live['epg']) || undefined,
                  logo: asString(live['logo']) || undefined,
              }))
              .filter((live) => /^https?:\/\//i.test(live.url))
        : [];
    return { sites, lives };
}

/** `class` may be an array or a raw JSON string depending on the CMS. */
export function parseCategories(body: unknown): CmsCategory[] {
    const result: CmsCategory[] = [];
    for (const entry of classesFrom(body)) {
        const record = asRecord(entry);
        if (!record) continue;
        const typeId = asString(record['type_id']);
        const typeName = asString(record['type_name']);
        if (!typeId || !typeName) continue;
        if (result.some((item) => item.type_id === typeId)) continue;
        result.push({
            type_id: typeId,
            type_name: typeName,
            ...(asString(record['type_pid'])
                ? { type_pid: asString(record['type_pid']) }
                : {}),
        });
    }
    return result;
}

function classesFrom(body: unknown): unknown[] {
    const record = asRecord(body);
    if (!record) return [];
    const value = record['class'];
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
        try {
            const parsed: unknown = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return [];
}

/** TVBox keeps the same filter values on both `class` and `list` shapes. */
function normalizeVod(entry: unknown): CmsVod | null {
    const record = asRecord(entry);
    if (!record) return null;
    const vodId = asString(record['vod_id']);
    const vodName = asString(record['vod_name']);
    if (!vodId || !vodName) return null;
    return {
        vod_id: vodId,
        vod_name: vodName,
        vod_pic: asString(record['vod_pic']) || undefined,
        vod_remarks: asString(record['vod_remarks']) || undefined,
        vod_year: asString(record['vod_year']) || undefined,
        vod_area: asString(record['vod_area']) || undefined,
        vod_actor: asString(record['vod_actor']) || undefined,
        vod_director: asString(record['vod_director']) || undefined,
        vod_content: asString(record['vod_content']) || undefined,
        type_name: asString(record['type_name']) || undefined,
        vod_play_from: asString(record['vod_play_from']) || undefined,
        vod_play_url: asString(record['vod_play_url']) || undefined,
    };
}

export function parseVodList(body: unknown): CmsVod[] {
    const record = asRecord(body);
    const list = record?.['list'];
    if (!Array.isArray(list)) return [];
    return list
        .map(normalizeVod)
        .filter((item): item is CmsVod => !!item);
}

export function parseVodDetail(body: unknown): CmsVod | null {
    return parseVodList(body)[0] ?? null;
}

/**
 * `vod_play_url` can contain several sources separated by `$$$`, each with
 * `name$url` entries separated by `#`. Pick the source with the most usable
 * entries so a broken first source does not hide the others.
 */
export function parseEpisodes(vod: CmsVod | null): TvboxEpisode[] {
    const raw = vod?.vod_play_url?.trim();
    if (!raw) return [];
    const groups = raw.split('$$$');
    let best: TvboxEpisode[] = [];
    for (const group of groups) {
        const episodes = group
            .split('#')
            .map((entry) => {
                const index = entry.indexOf('$');
                const name = index >= 0 ? entry.slice(0, index) : '';
                const url = index >= 0 ? entry.slice(index + 1) : entry;
                return {
                    name: name.trim() || `EP ${best.length + 1}`,
                    url: url.trim(),
                };
            })
            .filter(
                (episode) =>
                    /^https?:\/\//i.test(episode.url) ||
                    episode.url.startsWith('/')
            );
        if (episodes.length > best.length) best = episodes;
    }
    return best;
}

/** Removes CMS markup so the plot is plain text in the UI. */
export function stripHtml(value: string | undefined): string {
    return (value ?? '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

/** Converts a TVBox `#genre#` live text into an M3U playlist. */
export function tvboxLiveTextToM3u(text: string): string {
    const lines = text.split(/\r?\n/);
    const output = ['#EXTM3U'];
    let group = 'Live';
    for (const line of lines) {
        const value = line.trim();
        if (!value) continue;
        if (/,#genre#$/i.test(value)) {
            group = value.replace(/,#genre#$/i, '').trim() || group;
            continue;
        }
        const comma = value.indexOf(',');
        if (comma < 0) continue;
        const name = value.slice(0, comma).trim();
        const url = value.slice(comma + 1).trim();
        if (!name || !/^https?:\/\//i.test(url)) continue;
        output.push(
            `#EXTINF:-1 group-title="${group.replace(/"/g, "'")}",${name}`
        );
        output.push(url);
    }
    return output.join('\n');
}
