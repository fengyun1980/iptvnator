import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
} from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { TvboxApiService } from './tvbox-api.service';
import { TvboxLiveImportService } from './tvbox-live-import.service';
import {
    CmsCategory,
    CmsVod,
    parseEpisodes,
    stripHtml,
    supportedSites,
    TvboxEpisode,
    TvboxLiveSource,
    TvboxSearchHit,
    TvboxSite,
    TvboxSubscription,
} from './tvbox.models';
import { TvboxPlayerComponent } from './tvbox-player.component';
import {
    readTvboxSite,
    readTvboxSubscription,
    saveTvboxSite,
    saveTvboxSubscription,
} from './tvbox-storage';

/** TVBox subscription browser: live sources plus type-1 CMS catalogues. */
@Component({
    selector: 'app-tvbox-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [TranslateModule, TvboxPlayerComponent],
    templateUrl: './tvbox-page.component.html',
    styleUrl: './tvbox-page.component.scss',
})
export class TvboxPageComponent {
    private readonly api = inject(TvboxApiService);
    private readonly liveImport = inject(TvboxLiveImportService);

    readonly subscriptionUrl = signal(readTvboxSubscription());
    readonly subscription = signal<TvboxSubscription | null>(null);
    readonly sites = computed(() => supportedSites(this.subscription()));
    readonly liveSources = computed(() => this.subscription()?.lives ?? []);

    readonly setupOpen = signal(false);
    readonly loadingSubscription = signal(false);
    readonly errorKey = signal('');

    readonly selectedSite = signal<TvboxSite | null>(null);
    readonly categories = signal<CmsCategory[]>([]);
    readonly activeType = signal('');
    readonly items = signal<CmsVod[]>([]);
    readonly loadingList = signal(false);

    readonly searchQuery = signal('');
    readonly searchAllSites = signal(false);
    readonly searching = signal(false);
    readonly searchHits = signal<TvboxSearchHit[] | null>(null);

    readonly detail = signal<CmsVod | null>(null);
    readonly detailSite = signal<TvboxSite | null>(null);
    readonly detailLoading = signal(false);
    readonly playing = signal<TvboxEpisode | null>(null);
    readonly episodes = computed(() => parseEpisodes(this.detail()));
    readonly plot = computed(() => stripHtml(this.detail()?.vod_content));

    readonly importedLive = signal<Record<string, boolean>>({});

    constructor() {
        if (this.subscriptionUrl()) {
            void this.loadSubscription();
        }
    }

    async loadSubscription(): Promise<void> {
        const url = this.subscriptionUrl().trim();
        if (!url) {
            this.errorKey.set('TVBOX.URL_REQUIRED');
            return;
        }
        this.loadingSubscription.set(true);
        this.errorKey.set('');
        this.searchHits.set(null);
        this.detail.set(null);
        try {
            const subscription = await this.api.loadSubscription(url);
            if (!supportedSites(subscription).length) {
                this.subscription.set(null);
                this.errorKey.set('TVBOX.NO_SUPPORTED_SITES');
                return;
            }
            this.subscription.set(subscription);
            saveTvboxSubscription(url);
            this.setupOpen.set(false);
            const preferred = readTvboxSite();
            const site =
                supportedSites(subscription).find(
                    (entry) => (entry.key || entry.api) === preferred
                ) ?? supportedSites(subscription)[0];
            await this.selectSite(site);
        } catch (error) {
            this.subscription.set(null);
            this.errorKey.set(errorKeyOf(error));
        } finally {
            this.loadingSubscription.set(false);
        }
    }

    openSetup(): void {
        this.setupOpen.set(true);
    }

    onSiteChange(event: Event): void {
        const value = (event.target as HTMLSelectElement).value;
        const site = this.sites().find(
            (entry) => (entry.key || entry.api) === value
        );
        if (site) {
            saveTvboxSite(site.key || site.api);
            void this.selectSite(site);
        }
    }

    async selectSite(site: TvboxSite): Promise<void> {
        this.selectedSite.set(site);
        this.detail.set(null);
        this.detailSite.set(null);
        this.playing.set(null);
        this.searchHits.set(null);
        this.loadingList.set(true);
        this.errorKey.set('');
        try {
            const categories = await this.api.loadCategories(site);
            this.categories.set(categories);
            const first =
                categories.find(
                    (item) => !item.type_pid || item.type_pid === '0'
                ) ?? categories[0];
            const typeId = first?.type_id ?? '';
            this.activeType.set(typeId);
            this.items.set(await this.api.loadVideos(site, typeId));
        } catch (error) {
            this.categories.set([]);
            this.items.set([]);
            this.errorKey.set(errorKeyOf(error));
        } finally {
            this.loadingList.set(false);
        }
    }

    async chooseCategory(category: CmsCategory): Promise<void> {
        const site = this.selectedSite();
        if (!site) return;
        this.activeType.set(category.type_id);
        this.loadingList.set(true);
        try {
            this.items.set(
                await this.api.loadVideos(site, category.type_id)
            );
        } catch (error) {
            this.items.set([]);
            this.errorKey.set(errorKeyOf(error));
        } finally {
            this.loadingList.set(false);
        }
    }

    async search(): Promise<void> {
        const keyword = this.searchQuery().trim();
        const subscription = this.subscription();
        if (!keyword || !subscription) {
            this.searchHits.set(null);
            return;
        }
        this.searching.set(true);
        this.errorKey.set('');
        try {
            if (this.searchAllSites()) {
                this.searchHits.set(
                    await this.api.searchAll(subscription, keyword)
                );
            } else {
                const site = this.selectedSite();
                this.searchHits.set(
                    site
                        ? (await this.api.search(site, keyword)).map((vod) => ({
                              site,
                              vod,
                          }))
                        : []
                );
            }
        } catch (error) {
            this.searchHits.set([]);
            this.errorKey.set(errorKeyOf(error));
        } finally {
            this.searching.set(false);
        }
    }

    clearSearch(): void {
        this.searchQuery.set('');
        this.searchHits.set(null);
    }

    async openDetail(site: TvboxSite, vod: CmsVod): Promise<void> {
        this.detailLoading.set(true);
        this.playing.set(null);
        try {
            const detail = await this.api.loadDetail(site, vod.vod_id);
            this.detail.set(detail ?? vod);
            this.detailSite.set(site);
        } catch (error) {
            this.detail.set(vod);
            this.detailSite.set(site);
            this.errorKey.set(errorKeyOf(error));
        } finally {
            this.detailLoading.set(false);
        }
    }

    backToList(): void {
        this.detail.set(null);
        this.playing.set(null);
    }

    playEpisode(episode: TvboxEpisode): void {
        this.playing.set(episode);
    }

    async importLive(source: TvboxLiveSource): Promise<void> {
        try {
            await this.liveImport.importLive(source);
            this.importedLive.update((current) => ({
                ...current,
                [source.url]: true,
            }));
        } catch {
            // The notification already explains the failure.
        }
    }
}

function errorKeyOf(error: unknown): string {
    const message = error instanceof Error ? error.message : '';
    return message.startsWith('TVBOX.') ? message : 'TVBOX.LOAD_FAILED';
}
