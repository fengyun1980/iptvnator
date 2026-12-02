import { inject, Injectable } from '@angular/core';
import { Store } from '@ngrx/store';
import { PlaylistActions } from '@iptvnator/m3u-state';
import { DataService, resolvePlaylistParser } from '@iptvnator/services';
import { NotificationService } from '@iptvnator/services/notifications';
import { createPlaylistObject } from '@iptvnator/shared/m3u-utils';
import { TvboxLiveSource, tvboxLiveTextToM3u } from './tvbox.models';

/** Imports a TVBox `lives` entry as a normal IPTVnator playlist. */
@Injectable({ providedIn: 'root' })
export class TvboxLiveImportService {
    private readonly data = inject(DataService);
    private readonly store = inject(Store);
    private readonly notifications = inject(NotificationService);

    async importLive(source: TvboxLiveSource): Promise<void> {
        try {
            const text = await this.data.fetchText(source.url);
            const isM3u = text.replace(/^\s+/, '').startsWith('#EXTM3U');
            const playlistText = isM3u
                ? text
                : tvboxLiveTextToM3u(text);
            const parserModule = await import('iptv-playlist-parser');
            const parse = resolvePlaylistParser(parserModule);
            const parsed = parse(playlistText);
            const title = source.name?.trim() || 'TVBox Live';
            const playlist = createPlaylistObject(
                title,
                parsed,
                source.url,
                // A converted text source cannot be refreshed from its URL.
                isM3u ? 'URL' : 'TEXT'
            );
            this.store.dispatch(
                PlaylistActions.handleAddingPlaylistByUrl({
                    isTemporary: false,
                    playlist,
                })
            );
            this.notifications.success('TVBOX.LIVE_ADDED', { name: title });
        } catch (error) {
            console.error('TVBox live import failed:', error);
            this.notifications.error('TVBOX.LIVE_IMPORT_FAILED');
            throw error;
        }
    }
}
