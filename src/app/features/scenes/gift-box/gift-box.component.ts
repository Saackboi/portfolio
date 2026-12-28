import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender, ChangeDetectionStrategy, Component, effect, ElementRef, inject,
  Injector, input, numberAttribute, output, PLATFORM_ID, signal, viewChild
} from '@angular/core';
import { mountThreeScene } from '../../../shared/three/three-scene-host';
import type { GiftBoxScene, GiftPhase } from './gift-box-scene';
import type { GiftTheme } from './gift-scene';

@Component({
  selector: 'app-gift-box',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gift-box.component.html',
  styleUrl: './gift-box.component.css'
})
export class GiftBoxComponent {
  readonly theme = input<GiftTheme>('dark');
  readonly size = input(360, { transform: numberAttribute });
  readonly grow = input(1.2, { transform: numberAttribute });
  readonly boxColor = input('#c8102e');
  readonly ribbonColor = input('#f5c518');
  readonly openOnClick = input(true);
  readonly label = input('Abrir el regalo');
  readonly opened = output<void>();
  readonly revealed = output<void>();

  protected readonly ready = signal(false);
  protected readonly phase = signal<GiftPhase>('closed');
  private readonly browserReady = signal(false);
  private readonly sceneHost = viewChild.required<ElementRef<HTMLDivElement>>('sceneHost');
  private readonly content = viewChild.required<ElementRef<HTMLDivElement>>('content');
  private readonly injector = inject(Injector);
  private mounted?: ReturnType<typeof mountThreeScene<GiftBoxScene>>;
  private focusReveal = false;

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    afterNextRender(() => this.browserReady.set(true));
    effect(onCleanup => {
      if (!this.browserReady()) return;
      const appearance = { theme: this.theme(), boxColor: this.boxColor(), ribbonColor: this.ribbonColor() };
      const host = this.sceneHost().nativeElement;
      const content = this.content().nativeElement;
      this.ready.set(false);
      this.phase.set('closed');
      this.focusReveal = false;
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
        this.mounted?.dispose();
        this.mounted = undefined;
      });

      void import('./gift-box-scene').then(({ createGiftBoxScene }) => {
        if (cancelled) return;
        this.mounted = mountThreeScene(host, canvas => createGiftBoxScene(canvas, {
          ...appearance,
          content,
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
      // Reduced motion renders a single frame, so framing changes explicitly refresh it.
      if (this.ready()) this.mounted?.invalidate();
    });
  }

  open(): void {
    const mounted = this.mounted;
    if (mounted?.scene.open()) mounted.invalidate();
  }

  reset(): void {
    const mounted = this.mounted;
    if (mounted?.scene.reset()) mounted.invalidate();
  }

  protected activate(event: MouseEvent): void {
    this.focusReveal = (event.currentTarget as HTMLElement).matches(':focus-visible');
    this.open();
  }

  protected validSize(): number {
    const size = this.size();
    return Number.isFinite(size) && size > 0 ? size : 360;
  }

  private validGrow(): number {
    const grow = this.grow();
    return Number.isFinite(grow) ? Math.max(1, grow) : 1.2;
  }

  private showFallback(): void {
    this.mounted = undefined;
    this.ready.set(false);
    if (this.phase() === 'opening') this.setPhase('open');
  }

  private setPhase(phase: GiftPhase): void {
    this.phase.set(phase);
    if (phase === 'opening') this.opened.emit();
    if (phase === 'open') {
      if (this.focusReveal) {
        this.focusReveal = false;
        const content = this.content().nativeElement;
        if (content.childElementCount || content.textContent?.trim()) {
          afterNextRender(() => content.focus({ preventScroll: true }), { injector: this.injector });
        }
      }
      this.revealed.emit();
    }
  }
}
