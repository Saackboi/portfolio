import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender, ChangeDetectionStrategy, Component, effect, ElementRef, inject, Injector,
  input, output, PLATFORM_ID, signal, viewChild
} from '@angular/core';
import { mountThreeScene } from '../three-scene-host';
import { CRUMPLE_CLOSE_FOLD, CRUMPLE_HOLD_MS, isCrumpleComplete } from './crumple-gesture';
import { shouldDismissPaperDrop } from './paper-drop';
import type { PaperPoint, PaperScene } from './paper-scene';

type HoldSource = { pointer: number } | { key: string };
type Hold = HoldSource & { start: PaperPoint; offset: PaperPoint; startedAt: number; scene?: PaperScene };

const arrowDirections: Readonly<Record<string, PaperPoint>> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }
};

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
  private holdTimer?: number;
  private fold = 0;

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
            canvas => createPaperScene(canvas, image, () => this.status.set('ready'), active => this.active.set(active), amount => {
              this.fold = amount;
              this.tryCrumpleDismissal();
            }),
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
    this.beginHold({ pointer: event.pointerId }, { x: event.clientX, y: event.clientY });
  }

  protected pointerMove(event: PointerEvent): void {
    const hold = this.hold;
    if (!hold || !('pointer' in hold) || hold.pointer !== event.pointerId) return;
    this.moveHold(hold, { x: event.clientX - hold.start.x, y: event.clientY - hold.start.y });
    this.tryCrumpleDismissal();
  }

  protected pointerFinish(event: PointerEvent, cancelled = false): void {
    const hold = this.hold;
    if (!hold || !('pointer' in hold) || hold.pointer !== event.pointerId) return;
    const viewport = this.viewport().nativeElement.getBoundingClientRect();
    const { clientWidth: width, clientHeight: height } = this.sheet().nativeElement;
    if (!cancelled && shouldDismissPaperDrop(hold.start, { x: event.clientX, y: event.clientY }, viewport, { width, height })) {
      this.moveHold(hold, { x: event.clientX - hold.start.x, y: event.clientY - hold.start.y });
      this.dismissGesture();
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
    const hold = this.hold;
    const direction = arrowDirections[event.key];
    if (direction && hold && 'key' in hold) {
      event.preventDefault();
      const step = Math.max(18, Math.min(42, this.paperShortSide() * 0.085));
      this.moveHold(hold, { x: hold.offset.x + direction.x * step, y: hold.offset.y + direction.y * step });
      this.tryCrumpleDismissal();
      return;
    }
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (hold || event.repeat || this.closing()) return;
    const bounds = this.viewport().nativeElement.getBoundingClientRect();
    this.beginHold({ key: event.key }, { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 });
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
    window.clearTimeout(this.holdTimer);
    const hold = this.hold;
    this.hold = undefined;
    this.held.set(false);
    if (!hold || !('pointer' in hold)) return;
    const control = this.control().nativeElement;
    if (control.hasPointerCapture(hold.pointer)) control.releasePointerCapture(hold.pointer);
  }

  private beginHold(source: HoldSource, start: PaperPoint): void {
    const scene = this.status() === 'ready' ? this.mounted?.scene : undefined;
    this.hold = { ...source, start, offset: { x: 0, y: 0 }, startedAt: performance.now(), scene };
    this.held.set(true);
    scene?.hold(this.scenePoint(start));
    this.mounted?.invalidate();
    this.holdTimer = window.setTimeout(() => this.tryCrumpleDismissal(), CRUMPLE_HOLD_MS);
  }

  private moveHold(hold: Hold, offset: PaperPoint): void {
    hold.offset = offset;
    if (hold.scene) {
      hold.scene.drag(this.scenePoint({ x: hold.start.x + offset.x, y: hold.start.y + offset.y }));
      this.mounted?.invalidate();
    } else {
      this.staticOffset.set(offset);
    }
  }

  private scenePoint(point: PaperPoint): PaperPoint {
    const bounds = this.viewport().nativeElement.getBoundingClientRect();
    return { x: point.x - bounds.left - bounds.width / 2, y: bounds.top + bounds.height / 2 - point.y };
  }

  private paperShortSide(): number {
    const sheet = this.sheet().nativeElement;
    return Math.min(sheet.clientWidth, sheet.clientHeight);
  }

  private tryCrumpleDismissal(): void {
    const hold = this.hold;
    if (!hold || this.closing() || (hold.scene && this.fold < CRUMPLE_CLOSE_FOLD)) return;
    const elapsed = performance.now() - hold.startedAt;
    if (elapsed < CRUMPLE_HOLD_MS) return;
    if (isCrumpleComplete(elapsed, Math.hypot(hold.offset.x, hold.offset.y), this.paperShortSide(), true)) {
      this.dismissGesture();
    }
  }

  private dismissGesture(): void {
    this.endHold();
    this.discarded.emit();
  }

  private showFallback(): void {
    this.mounted = undefined;
    this.release(true);
    this.active.set(false);
    this.status.set('fallback');
  }
}
