import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender, ChangeDetectionStrategy, Component, effect, ElementRef, inject, Injector,
  input, output, PLATFORM_ID, signal, viewChild
} from '@angular/core';
import { mountThreeScene } from '../three-scene-host';
import { shouldDismissPaperDrop } from './paper-drop';
import type { PaperPoint, PaperScene } from './paper-scene';

type Hold = { pointer: number; start: PaperPoint; scene?: PaperScene } | { key: string; scene: PaperScene };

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
  readonly image = input.required<HTMLImageElement>();
  readonly closing = input(false);
  readonly discarded = output<void>();

  protected readonly status = signal<'loading' | 'ready' | 'fallback'>('loading');
  protected readonly held = signal(false);
  protected readonly active = signal(false);
  protected readonly staticOffset = signal<PaperPoint>({ x: 0, y: 0 });
  private readonly imageSlot = viewChild.required<ElementRef<HTMLDivElement>>('imageSlot');
  private readonly sheet = viewChild.required<ElementRef<HTMLDivElement>>('sheet');
  private readonly viewport = viewChild.required<ElementRef<HTMLDivElement>>('viewport');
  private readonly control = viewChild.required<ElementRef<HTMLButtonElement>>('control');
  private readonly injector = inject(Injector);
  private mounted?: ReturnType<typeof mountThreeScene<PaperScene>>;
  private hold?: Hold;

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    effect(onCleanup => {
      const image = this.image();
      this.status.set('loading');
      let cancelled = false;
      const render = afterNextRender(() => {
        image.classList.add('paper-image');
        image.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none;user-select:none';
        this.imageSlot().nativeElement.append(image);
        void import('./paper-scene').then(({ createPaperScene }) => {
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
        image.remove();
      });
    });
  }

  focus(): void {
    this.control().nativeElement.focus({ preventScroll: true });
  }

  protected pointerDown(event: PointerEvent): void {
    if (this.closing() || this.hold || !event.isPrimary || event.button !== 0) return;
    const control = event.currentTarget as HTMLButtonElement;
    event.preventDefault();
    this.focus();
    control.setPointerCapture(event.pointerId);
    const scene = this.status() === 'ready' ? this.mounted?.scene : undefined;
    this.hold = { pointer: event.pointerId, start: { x: event.clientX, y: event.clientY }, scene };
    this.held.set(true);
    scene?.hold(this.pointerLocation(event));
    this.mounted?.invalidate();
  }

  protected pointerMove(event: PointerEvent): void {
    const hold = this.hold;
    if (!hold || !('pointer' in hold) || hold.pointer !== event.pointerId) return;
    if (hold.scene) {
      hold.scene.drag(this.pointerLocation(event));
      this.mounted?.invalidate();
    } else {
      this.staticOffset.set({ x: event.clientX - hold.start.x, y: event.clientY - hold.start.y });
    }
  }

  protected pointerFinish(event: PointerEvent, cancelled = false): void {
    const hold = this.hold;
    if (!hold || !('pointer' in hold) || hold.pointer !== event.pointerId) return;
    const viewport = this.viewport().nativeElement.getBoundingClientRect();
    const { clientWidth: width, clientHeight: height } = this.sheet().nativeElement;
    if (!cancelled && shouldDismissPaperDrop(hold.start, { x: event.clientX, y: event.clientY }, viewport, { width, height })) {
      this.pointerMove(event);
      this.endHold();
      this.discarded.emit();
      return;
    }
    this.release(cancelled);
  }

  protected keyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && !this.closing() && (this.hold || this.active())) {
      event.preventDefault();
      event.stopPropagation();
      this.release(true);
      return;
    }
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    const scene = this.status() === 'ready' ? this.mounted?.scene : undefined;
    if (!scene || this.hold || event.repeat || this.closing()) return;
    this.hold = { key: event.key, scene };
    this.held.set(true);
    scene.hold();
    this.mounted?.invalidate();
  }

  protected keyUp(event: KeyboardEvent): void {
    if (!this.hold || !('key' in this.hold) || this.hold.key !== event.key) return;
    event.preventDefault();
    this.release();
  }

  protected release(immediate = false): void {
    if (this.closing() && !this.hold) return;
    const hold = this.hold;
    this.endHold();
    this.staticOffset.set({ x: 0, y: 0 });
    if (hold?.scene === this.mounted?.scene || (!hold && !this.closing())) {
      this.mounted?.scene.release(immediate);
      this.mounted?.invalidate();
    }
  }

  protected onVisibility(): void {
    if (this.viewport().nativeElement.ownerDocument.hidden) this.release(true);
  }

  private endHold(): void {
    const hold = this.hold;
    this.hold = undefined;
    this.held.set(false);
    if (!hold || !('pointer' in hold)) return;
    const control = this.control().nativeElement;
    if (control.hasPointerCapture(hold.pointer)) control.releasePointerCapture(hold.pointer);
  }

  private pointerLocation(event: PointerEvent): PaperPoint {
    const bounds = this.viewport().nativeElement.getBoundingClientRect();
    return { x: event.clientX - bounds.left - bounds.width / 2, y: bounds.top + bounds.height / 2 - event.clientY };
  }

  private showFallback(): void {
    this.mounted = undefined;
    this.release(true);
    this.active.set(false);
    this.status.set('fallback');
  }
}
