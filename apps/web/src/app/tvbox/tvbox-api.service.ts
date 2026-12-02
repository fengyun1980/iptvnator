import { inject, Injectable } from '@angular/core';
import { DataService } from '@iptvnator/services';
import {
    CmsCategory,
    CmsVod,
    parseCategories,
    parseSubscription,
    parseVodDetail,
    parseVodList,
    supportedSites,
    TvboxSearchHit,
    TvboxSite,
    TvboxSubscription,
} from './tvbox.models';

interface CmsRequest {
    [key: string]: string;
}

/** Reads TVBox configuration and 苹果CMS V10 APIs through the backend proxy. */
@Injectable({ providedIn: 'root' })
export class TvboxApiService {
    private readonly data = inject(DataService);

    async loadSubscription(url: string): Promise<TvboxSubscription> {
        const text = await this.data.fetchText(url);
        let parsed: unknown;
        try {
            parsed = JSON.parse(text);
        } catch {
            throw new Error('TVBOX.NOT_A_SUBSCRIPTION');
        }
        return parseSubscription(parsed);
    }

    async loadCategories(site: TvboxSite): Promise<CmsCategory[]> {
        const body = await this.getJson(site, { ac: 'list' });
        return parseCategories(body);
    }

    async loadVideos(
        site: TvboxSite,
        typeId: string,
        page = 1
    ): Promise<CmsVod[]> {
        const params: CmsRequest = { ac: 'detail', pg: String(page) };
        if (typeId) params['t'] = typeId;
        const body = await this.getJson(site, params);
        return parseVodList(body);
    }

    async search(site: TvboxSite, keyword: string): Promise<CmsVod[]> {
        const body = await this.getJson(site, {
            ac: 'detail',
            wd: keyword,
            pg: '1',
        });
        return parseVodList(body);
    }

    async searchAll(
        subscription: TvboxSubscription,
        keyword: string
    ): Promise<TvboxSearchHit[]> {
        const sites = supportedSites(subscription).filter(
            (site) => Number(site.searchable ?? 1) !== 0
        );
        const results = await Promise.all(
            sites.map(async (site) => {
                try {
                    return { site, vods: await this.search(site, keyword) };
                } catch {
                    return null;
                }
            })
        );
        const hits: TvboxSearchHit[] = [];
        for (const result of results) {
            if (!result) continue;
            for (const vod of result.vods) {
                hits.push({ site: result.site, vod });
            }
        }
        return hits;
    }

    async loadDetail(site: TvboxSite, vodId: string): Promise<CmsVod | null> {
        const body = await this.getJson(site, {
            ac: 'detail',
            ids: vodId,
        });
        return parseVodDetail(body);
    }

    private async getJson(
        site: TvboxSite,
        params: CmsRequest
    ): Promise<unknown> {
        const text = await this.data.fetchText(buildApiUrl(site.api, params));
        try {
            return JSON.parse(text);
        } catch {
            throw new Error('TVBOX.BAD_RESPONSE');
        }
    }
}

export function buildApiUrl(api: string, params: CmsRequest): string {
    const separator = api.includes('?') ? '&' : '?';
    return `${api}${separator}${new URLSearchParams(params).toString()}`;
}
