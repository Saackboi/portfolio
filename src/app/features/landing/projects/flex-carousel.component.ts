import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed,
  effect, inject, input, model, output, signal, untracked, viewChild
} from '@angular/core';

import { createFlexCarousel, flexCarouselSettings } from './flex-carousel.engine';
import type { BendPreset, FlexCarouselEngine, FlexCarouselItem, FlexCarouselSettings } from './flex-carousel.engine';

@Component({
  selector: 'app-flex-carousel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  templateUrl: './flex-carousel.component.html',
  styleUrl: './flex-carousel.component.css'
})
export class FlexCarouselComponent {
  readonly items = input.required<readonly FlexCarouselItem[]>();
  readonly preset = input<BendPreset>('liquid');
  readonly options = input<Partial<FlexCarouselSettings>>({});
  readonly activeIndex = model(0);
  readonly selected = output<number>();

  private readonly injector = inject(Injector);
  private readonly viewport = viewChild.required<ElementRef<HTMLDivElement>>('viewport');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private engine?: FlexCarouselEngine;
  private pointerStart?: { id: number; x: number; y: number };
  private dragged = false;
  private lastWheelAt = -Infinity;
  private readonly settings = computed(() => flexCarouselSettings(this.preset(), this.options()));
  protected readonly cardHeight = computed(() => Math.min(1, Math.max(0, this.settings().cardHeight)) * 100 + '%');
  protected readonly widestAspect = computed(() => this.items().reduce((widest, item) => {
    const ratio = item.image ? item.image.naturalWidth / item.image.naturalHeight : 640 / 420;
    return Math.max(widest, ratio);
  }, 1));
  protected readonly mode = signal<'pending' | 'webgl' | 'fallback'>('pending');
  protected readonly fallback = computed(() => this.mode() === 'fallback');

  protected readonly visibleItems = computed(() => {
    const items = this.items();
    if (!items.length) return { left: [], center: undefined, right: [] };
    const active = Math.min(this.activeIndex(), items.length - 1);
    const card = (offset: number) => {
      const index = this.wrap(active + offset);
      return { index, item: items[index] };
    };
    const count = items.length - 1;
    return {
      left: Array.from({ length: count }, (_, index) => card(index - count)),
      center: card(0),
      right: Array.from({ length: count }, (_, index) => card(index + 1))
    };
  });

  constructor() {
    effect(onCleanup => {
      const items = this.items();
      const settings = this.settings();
      const pending = afterNextRender(() => {
        const canvas = this.canvas().nativeElement;
        try {
          this.engine = createFlexCarousel(
            this.viewport().nativeElement, canvas, items,
            settings,
            untracked(this.activeIndex),
            {
              change: index => this.activeIndex.set(index),
              select: index => this.selected.emit(index),
              unavailable: () => {
                this.engine?.dispose();
                this.engine = undefined;
                this.mode.set('fallback');
              }
            }
          ) ?? undefined;
        } catch {
          this.engine = undefined;
        }
        this.mode.set(this.engine ? 'webgl' : 'fallback');
      }, { injector: this.injector });

      onCleanup(() => {
        pending.destroy();
        this.engine?.dispose();
        this.engine = undefined;
      });
    });
  }

  move(delta: number): void {
    if (this.engine) {
      this.engine.move(delta);
    } else if (this.items().length > 1) {
      this.activeIndex.set(this.wrap(this.activeIndex() + delta));
    }
  }

  protected fallbackKey(event: KeyboardEvent): void {
    if (!this.fallback()) return;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowUp': this.move(-1); break;
      case 'ArrowRight':
      case 'ArrowDown': this.move(1); break;
      case 'Home': this.activeIndex.set(0); break;
      case 'End': this.activeIndex.set(this.items().length - 1); break;
      case 'Enter':
      case ' ':
        if (event.target !== event.currentTarget) return;
        if (!event.repeat) this.selected.emit(this.activeIndex());
        break;
      default: return;
    }
    event.preventDefault();
  }

  protected fallbackDown(event: PointerEvent): void {
    if (!this.fallback() || !event.isPrimary || event.button !== 0) return;
    this.dragged = false;
    this.pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  protected fallbackMove(event: PointerEvent): void {
    const start = this.pointerStart;
    if (!start || start.id !== event.pointerId || this.dragged) return;
    const dx = Math.abs(event.clientX - start.x);
    const dy = Math.abs(event.clientY - start.y);
    if (dy > 10 && dy > dx) {
      this.pointerStart = undefined;
    } else if (dx > 10) {
      this.dragged = true;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    }
  }

  protected fallbackUp(event: PointerEvent): void {
    const start = this.pointerStart;
    if (!start || start.id !== event.pointerId) return;
    this.pointerStart = undefined;
    const dx = event.clientX - start.x;
    if (this.dragged && Math.abs(dx) >= 24) this.move(dx < 0 ? 1 : -1);
  }

  protected cancelPointer(): void {
    this.pointerStart = undefined;
  }

  protected fallbackClick(index: number, event: MouseEvent): void {
    if (!this.dragged || event.detail === 0) this.selected.emit(index);
  }

  protected fallbackWheel(event: WheelEvent): void {
    if (!this.fallback() || event.ctrlKey || this.items().length < 2) return;
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if (!horizontal && !event.shiftKey && !this.settings().captureWheel) return;
    const delta = horizontal ? event.deltaX : event.deltaY;
    if (delta === 0) return;
    event.preventDefault();
    if (event.timeStamp - this.lastWheelAt < 150) return;
    this.lastWheelAt = event.timeStamp;
    this.move(Math.sign(delta));
  }

  private wrap(index: number): number {
    const count = this.items().length;
    return (index % count + count) % count;
  }
}
