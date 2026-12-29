import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject,
  Injector, input, numberAttribute, output, PLATFORM_ID, signal, viewChild
} from '@angular/core';
import { mountThreeScene } from '../../../shared/three/three-scene-host';
import type { GiftBoxScene, GiftPhase } from './gift-box-scene';
import { loadPostcardImage } from './gift-postcard-image';
import { GiftPostcardComponent } from './gift-postcard.component';
import type { GiftTheme } from './gift-scene';

@Component({
  selector: 'app-gift-box',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GiftPostcardComponent],
  host: {
    '[class.gift-widget--focusing]': 'showFocusStage()',
    '[style.--gift-paper]': 'boxColor()',
    '[style.--gift-ribbon]': 'ribbonColor()',
    '(document:keydown)': 'onFocusKey($event)'
  },
  templateUrl: './gift-box.component.html',
  styleUrl: './gift-box.component.css'
})
export class GiftBoxComponent {
  readonly postcardSrc = input.required<string>();
  readonly postcardAlt = input.required<string>();
  readonly theme = input<GiftTheme>('dark');
  readonly size = input(360, { transform: numberAttribute });
  readonly grow = input(1.2, { transform: numberAttribute });
  readonly boxColor = input('#c8102e');
  readonly ribbonColor = input('#f5c518');
  readonly openOnClick = input(true);
  readonly renderScene = input(true);
  readonly label = input('Abrir el regalo');
  readonly focusing = output<boolean>();

  protected readonly ready = signal(false);
  protected readonly phase = signal<GiftPhase>('closed');
  protected readonly postcard = signal<HTMLImageElement | null>(null);
  protected readonly announcement = signal('');
  protected readonly fallbackOpening = signal(false);
  protected readonly showFocusStage = computed(() => this.phase() === 'opening' ||
    (this.phase() === 'open' && !this.postcard()));
  private readonly browserReady = signal(false);
  private readonly sceneEnabled = signal(true);
  private readonly sceneHost = viewChild.required<ElementRef<HTMLDivElement>>('sceneHost');
  private readonly focusStage = viewChild<ElementRef<HTMLDivElement>>('focusStage');
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly anchor = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private mounted?: ReturnType<typeof mountThreeScene<GiftBoxScene>>;
  private imageRequest?: Promise<HTMLImageElement>;
  private imageFailed = false;

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    inject(DestroyRef).onDestroy(() => { this.imageRequest = undefined; });
    afterNextRender(() => this.browserReady.set(true));

    effect(onCleanup => {
      if (!this.browserReady() || !this.sceneEnabled() || !this.renderScene()) return;
      const appearance = { theme: this.theme(), boxColor: this.boxColor(), ribbonColor: this.ribbonColor() };
      const host = this.sceneHost().nativeElement;
      this.ready.set(false);
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
        this.releaseScene();
      });

      void import('./gift-box-scene').then(({ createGiftBoxScene }) => {
        if (cancelled || !this.sceneEnabled()) return;
        this.mounted = mountThreeScene(host, canvas => createGiftBoxScene(canvas, {
          ...appearance,
          anchor: this.anchor.nativeElement,
          framing: () => ({ size: this.validSize(), grow: this.validGrow() }),
          onReady: () => this.ready.set(true),
          onPhase: phase => this.setPhase(phase)
        }), () => this.showFallback());
      }).catch(() => {
        if (!cancelled) this.showFallback();
      });
    });

    effect(() => {
      this.size();
      this.grow();
      if (this.ready()) this.mounted?.invalidate();
    });
  }

  open(): void {
    if (this.phase() !== 'closed') return;
    if (!this.mounted?.scene.open()) this.openWithPoster();
  }

  reset(): void {
    if (this.phase() === 'closed') return;
    if (!this.mounted?.scene.reset()) this.setPhase('closed');
    afterNextRender(() => this.trigger()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector
    });
  }

  protected onFocusKey(event: KeyboardEvent): void {
    if (!this.showFocusStage()) return;
    if (event.key === 'Escape') this.reset();
    else if (event.key !== 'Tab') return;
    event.preventDefault();
    event.stopPropagation();
  }

  protected validSize(): number {
    const size = this.size();
    return Number.isFinite(size) && size > 0 ? size : 360;
  }

  private validGrow(): number {
    const grow = this.grow();
    return Number.isFinite(grow) ? Math.max(1, grow) : 1.2;
  }

  private releaseScene(): void {
    this.mounted?.dispose();
    this.mounted = undefined;
  }

  private showFallback(): void {
    this.mounted = undefined;
    this.ready.set(false);
    if (this.phase() === 'opening') this.openWithPoster();
  }

  private openWithPoster(): void {
    this.fallbackOpening.set(true);
    this.setPhase('open');
  }

  private preloadPostcard(): void {
    if (this.imageRequest) return;
    this.announcement.set('');
    const request = loadPostcardImage(this.anchor.nativeElement.ownerDocument, this.postcardSrc(), this.postcardAlt());
    this.imageRequest = request;
    void request.then(image => {
      if (this.imageRequest !== request) return;
      this.postcard.set(image);
      if (this.phase() === 'open') this.focusing.emit(false);
    }).catch(() => {
      if (this.imageRequest !== request) return;
      this.imageFailed = true;
      if (this.phase() === 'open') this.announceImageFailure();
    });
  }

  private announceImageFailure(): void {
    this.announcement.set('La postal no se pudo cargar. Puedes volver a abrir el regalo para intentarlo de nuevo.');
    this.reset();
  }

  private setPhase(phase: GiftPhase): void {
    this.phase.set(phase);
    this.sceneHost().nativeElement.classList.toggle('gift-scene--focused', phase === 'opening');
    this.focusing.emit(this.showFocusStage());

    if (phase === 'closed') {
      this.fallbackOpening.set(false);
      this.imageRequest = undefined;
      this.imageFailed = false;
      this.postcard.set(null);
    } else {
      this.preloadPostcard();
    }

    if (phase === 'open') {
      this.releaseScene();
      this.ready.set(false);
      this.sceneEnabled.set(false);
      if (this.imageFailed) {
        this.announceImageFailure();
        return;
      }
    } else {
      this.sceneEnabled.set(true);
      this.mounted?.measure();
    }

    if (this.showFocusStage()) {
      afterNextRender(() => this.focusStage()?.nativeElement.focus({ preventScroll: true }), {
        injector: this.injector
      });
    }
  }
}
