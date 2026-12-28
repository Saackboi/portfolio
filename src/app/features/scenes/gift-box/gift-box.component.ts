import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender, ChangeDetectionStrategy, Component, effect, ElementRef, inject,
  Injector, input, numberAttribute, output, PLATFORM_ID, signal, viewChild
} from '@angular/core';
import { mountThreeScene } from '../../../shared/three/three-scene-host';
import type { GiftBoxScene, GiftPhase } from './gift-box-scene';
import { GiftPostcardComponent } from './gift-postcard.component';
import type { GiftTheme } from './gift-scene';

@Component({
  selector: 'app-gift-box',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GiftPostcardComponent],
  host: {
    '[class.gift-widget--focusing]': 'phase() === "opening"',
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
  readonly label = input('Abrir el regalo');
  readonly focusing = output<boolean>();

  protected readonly ready = signal(false);
  protected readonly phase = signal<GiftPhase>('closed');
  private readonly browserReady = signal(false);
  private readonly sceneEnabled = signal(true);
  private readonly sceneHost = viewChild.required<ElementRef<HTMLDivElement>>('sceneHost');
  private readonly focusStage = viewChild<ElementRef<HTMLDivElement>>('focusStage');
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly anchor = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private mounted?: ReturnType<typeof mountThreeScene<GiftBoxScene>>;
  private openRequested = false;
  private sceneFailed = false;

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    afterNextRender(() => this.browserReady.set(true));

    effect(onCleanup => {
      if (!this.browserReady() || !this.sceneEnabled()) return;
      const appearance = { theme: this.theme(), boxColor: this.boxColor(), ribbonColor: this.ribbonColor() };
      const host = this.sceneHost().nativeElement;
      this.ready.set(false);
      this.sceneFailed = false;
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
          onReady: () => {
            this.ready.set(true);
            if (this.openRequested) this.open();
          },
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
    if (this.mounted?.scene.open()) return;
    if (this.sceneFailed) this.setPhase('open');
    else this.openRequested = true;
  }

  reset(): void {
    if (this.phase() === 'closed') return;
    if (!this.mounted?.scene.reset()) this.setPhase('closed');
    afterNextRender(() => this.trigger()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector
    });
  }

  protected onFocusKey(event: KeyboardEvent): void {
    if (this.phase() !== 'opening') return;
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
    this.sceneFailed = true;
    if (this.phase() === 'opening' || this.openRequested) this.setPhase('open');
  }

  private setPhase(phase: GiftPhase): void {
    this.openRequested = false;
    this.phase.set(phase);
    const focusing = phase === 'opening';
    this.sceneHost().nativeElement.classList.toggle('gift-scene--focused', focusing);
    this.focusing.emit(focusing);

    if (phase === 'open') {
      this.releaseScene();
      this.ready.set(false);
      this.sceneEnabled.set(false);
      return;
    }

    this.sceneEnabled.set(true);
    this.mounted?.measure();
    if (focusing) {
      afterNextRender(() => this.focusStage()?.nativeElement.focus({ preventScroll: true }), {
        injector: this.injector
      });
    }
  }
}
