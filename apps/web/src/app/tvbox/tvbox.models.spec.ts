import {
    parseEpisodes,
    parseSubscription,
    parseVodList,
    supportedSites,
    tvboxLiveTextToM3u,
} from './tvbox.models';

describe('tvbox models', () => {
    it('keeps only JSON (type 1) sites and http live sources', () => {
        const subscription = parseSubscription({
            sites: [
                { name: 'Json', type: 1, api: 'https://cms.example.test' },
                { name: 'Spider', type: 3, api: 'https://spider.example.test' },
            ],
            lives: [
                { name: 'Local', type: 0, url: 'http://192.0.2.10:8080/live.m3u' },
                { name: 'Bad', type: 0, url: 'file:///tmp/live.m3u' },
            ],
        });

        expect(supportedSites(subscription).map((site) => site.name)).toEqual([
            'Json',
        ]);
        expect(subscription.lives).toHaveLength(1);
    });

    it('parses the CMS list shape and the detail fields', () => {
        const vods = parseVodList({
            list: [
                {
                    vod_id: 7,
                    vod_name: 'Synthetic title',
                    vod_pic: 'https://image.example.test/poster.jpg',
                    vod_play_from: 'm3u8',
                    vod_play_url:
                        '第1集$https://media.example.test/1.m3u8#第2集$https://media.example.test/2.m3u8',
                },
            ],
        });

        expect(vods).toHaveLength(1);
        expect(vods[0].vod_id).toBe('7');
        expect(parseEpisodes(vods[0]).map((episode) => episode.name)).toEqual([
            '第1集',
            '第2集',
        ]);
    });

    it('picks the source group with the most episodes', () => {
        const episodes = parseEpisodes({
            vod_id: '1',
            vod_name: 'Title',
            vod_play_url:
                'broken$ftp://nope#broken2$https://media.example.test/x.m3u8$$$A$https://media.example.test/a.m3u8#B$https://media.example.test/b.m3u8',
        });

        expect(episodes.map((episode) => episode.name)).toEqual(['A', 'B']);
    });

    it('converts TVBox #genre# text into an M3U playlist', () => {
        const m3u = tvboxLiveTextToM3u(
            '央视,#genre#\nCCTV1,https://media.example.test/cctv1.m3u8\n地方,#genre#\n上海卫视,https://media.example.test/sh.m3u8'
        );

        expect(m3u).toContain('#EXTM3U');
        expect(m3u).toContain('group-title="央视"');
        expect(m3u).toContain('group-title="地方"');
        expect(m3u).toContain('https://media.example.test/sh.m3u8');
    });
});
