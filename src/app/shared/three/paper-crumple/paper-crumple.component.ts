import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender, ChangeDetectionStrategy, Component, effect, ElementRef, inject, Injector,
  input, output, PLATFORM_ID, signal, viewChild
} from '@angular/core';
import { mountThreeScene } from '../three-scene-host';
import type { PaperPoint, PaperScene } from './paper-scene';

type Hold = { pointer: number } | { key: string };

@Component({
  selector: 'app-paper-crumple',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './paper-crumple.component.html',
  styleUrl: './paper-crumple.component.css',
  host: {
    '(window:blur)': 'release(true)',
    '(document:visibilitychange)': 'onVisibility()'
  }
})
export class PaperCrumpleComponent {
  readonly src = input.required<string>();
  readonly alt = input.required<string>();
  readonly width = input<number>();
  readonly height = input<number>();
  readonly unavailable = output<boolean>();

  protected readonly status = signal<'loading' | 'ready' | 'fallback'>('loading');
  protected readonly held = signal(false);
  protected readonly active = signal(false);
  private readonly browserReady = signal(false);
  private readonly image = viewChild.required<ElementRef<HTMLImageElement>>('image');
  private readonly viewport = viewChild.required<ElementRef<HTMLDivElement>>('viewport');
  private readonly control = viewChild<ElementRef<HTMLButtonElement>>('control');
  private readonly injector = inject(Injector);
  private mounted?: ReturnType<typeof mountThreeScene<PaperScene>>;
  private hold?: Hold;

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    afterNextRender(() => this.browserReady.set(true));
    effect(onCleanup => {
      if (!this.browserReady()) return;
      this.src();
      this.status.set('loading');
      let cancelled = false;
      const render = afterNextRender(() => {
        const image = this.image().nativeElement;
        void image.decode().then(async () => {
          if (cancelled) return;
          const { createPaperScene } = await import('./paper-scene');
          if (cancelled) return;
          this.mounted = mountThreeScene(
            this.viewport().nativeElement,
            canvas => createPaperScene(canvas, image, () => this.status.set('ready'), active => this.active.set(active)),
            () => this.showFallback()
          );
        }).catch(() => {
          if (!cancelled) this.showFallback();
        });
      }, { injector: this.injector });

      onCleanup(() => {
        cancelled = true;
        render.destroy();
        this.release(true);
        this.active.set(false);
        this.mounted?.dispose();
        this.mounted = undefined;
      });
    });
  }

  protected pointerDown(event: PointerEvent): void {
    if (!this.mounted || this.hold || !event.isPrimary || event.button !== 0) return;
    const control = event.currentTarget as HTMLButtonElement;
    event.preventDefault();
    control.focus({ preventScroll: true });
    control.setPointerCapture(event.pointerId);
    this.hold = { pointer: event.pointerId };
    this.held.set(true);
    this.mounted.scene.hold(this.pointerLocation(event));
    this.mounted.invalidate();
  }

  protected pointerMove(event: PointerEvent): void {
    if (!this.pointerMatches(event) || !this.mounted) return;
    this.mounted.scene.drag(this.pointerLocation(event));
    this.mounted.invalidate();
  }

  protected pointerFinish(event: PointerEvent, immediate = false): void {
    if (this.pointerMatches(event)) this.release(immediate);
  }

  protected keyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && (this.hold || this.active())) {
      event.preventDefault();
      event.stopPropagation();
      this.release(true);
      return;
    }
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!this.mounted || this.hold || event.repeat) return;
    this.hold = { key: event.key };
    this.held.set(true);
    this.mounted.scene.hold();
    this.mounted.invalidate();
  }

  protected keyUp(event: KeyboardEvent): void {
    if (!this.hold || !('key' in this.hold) || this.hold.key !== event.key) return;
    event.preventDefault();
    this.release();
  }

  protected release(immediate = false): void {
    const hold = this.hold;
    this.hold = undefined;
    this.held.set(false);
    const control = this.control()?.nativeElement;
    if (hold && 'pointer' in hold && control?.hasPointerCapture(hold.pointer)) {
      control.releasePointerCapture(hold.pointer);
    }
    this.mounted?.scene.release(immediate);
    this.mounted?.invalidate();
  }

  protected onVisibility(): void {
    if (this.viewport().nativeElement.ownerDocument.hidden) this.release(true);
  }

  private pointerMatches(event: PointerEvent): boolean {
    return !!this.hold && 'pointer' in this.hold && this.hold.pointer === event.pointerId;
  }

  private pointerLocation(event: PointerEvent): PaperPoint {
    const bounds = this.viewport().nativeElement.getBoundingClientRect();
    return { x: event.clientX - bounds.left - bounds.width / 2, y: bounds.top + bounds.height / 2 - event.clientY };
  }

  private showFallback(): void {
    this.mounted = undefined;
    const control = this.control()?.nativeElement;
    const hadFocus = !!control && control.ownerDocument.activeElement === control;
    this.release(true);
    this.active.set(false);
    this.status.set('fallback');
    this.unavailable.emit(hadFocus);
  }
}
