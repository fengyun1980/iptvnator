import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    Input,
    OnChanges,
    OnDestroy,
    ViewChild,
    signal,
} from '@angular/core';

/** Minimal inline player for a TVBox episode or movie stream. */
@Component({
    selector: 'app-tvbox-player',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="tvbox-player">
            <video
                #video
                controls
                playsinline
                preload="metadata"
                [poster]="poster ?? ''"
            ></video>
            @if (failed()) {
                <p class="tvbox-player__error">{{ errorText }}</p>
            }
        </div>
    `,
    styles: [
        `
            .tvbox-player {
                position: relative;
                width: 100%;
                background: #000;
                border-radius: 12px;
                overflow: hidden;
                aspect-ratio: 16 / 9;
            }
            video {
                width: 100%;
                height: 100%;
                display: block;
                background: #000;
            }
            .tvbox-player__error {
                position: absolute;
                inset: auto 0 0;
                margin: 0;
                padding: 8px 12px;
                color: #fff;
                background: rgb(0 0 0 / 65%);
                font-size: var(--app-text-sm, 13px);
            }
        `,
    ],
})
export class TvboxPlayerComponent implements OnChanges, OnDestroy {
    @Input() src?: string;
    @Input() poster?: string;
    @Input() errorText = 'Playback failed';

    @ViewChild('video') private videoRef?: ElementRef<HTMLVideoElement>;

    readonly failed = signal(false);
    private hls?: { destroy: () => void };

    ngOnChanges(): void {
        void this.load();
    }

    ngOnDestroy(): void {
        this.destroy();
    }

    private destroy(): void {
        this.hls?.destroy();
        this.hls = undefined;
        const video = this.videoRef?.nativeElement;
        if (video) {
            video.pause();
            video.removeAttribute('src');
            video.load();
        }
    }

    private async load(): Promise<void> {
        const video = this.videoRef?.nativeElement;
        if (!video || !this.src) return;
        this.failed.set(false);
        this.destroy();
        const src = this.src;
        video.onerror = () => this.failed.set(true);
        if (/\.m3u8(\?|$)/i.test(src)) {
            const module = await import('hls.js');
            const Hls = module.default;
            if (Hls.isSupported()) {
                const hls = new Hls({ enableWorker: true });
                hls.on(Hls.Events.ERROR, (_event, data) => {
                    if (data.fatal) this.failed.set(true);
                });
                hls.loadSource(src);
                hls.attachMedia(video);
                this.hls = hls;
            } else {
                video.src = src;
            }
        } else {
            video.src = src;
        }
        try {
            await video.play();
        } catch {
            // Autoplay can be blocked; the native controls stay available.
        }
    }
}
