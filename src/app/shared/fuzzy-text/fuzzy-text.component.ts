import {
  afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input,
  NgZone, viewChild
} from '@angular/core';
import { drawFuzzyFrame, FuzzyBitmap, rasterizeText } from './fuzzy-text-canvas';

@Component({
  selector: 'span[appFuzzyText]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<span #ink class="fuzzy-ink">{{ text() }}</span><canvas #canvas aria-hidden="true"></canvas>',
  styles: `
    :host { position: relative; }
    canvas { position: absolute; display: none; pointer-events: none; }
    :host([data-fuzzy-active]) canvas { display: block; }
    :host([data-fuzzy-active]) .fuzzy-ink { color: transparent; }
    @media (prefers-reduced-motion: reduce), (forced-colors: active), print {
      :host([data-fuzzy-active]) canvas { display: none; }
      :host([data-fuzzy-active]) .fuzzy-ink { color: inherit; }
    }
  `
})
export class FuzzyTextComponent {
  readonly text = input.required<string>();
  readonly enabled = input(true);
  readonly baseIntensity = input(0.16);
  readonly hoverIntensity = input(0.48);
  readonly fuzzRange = input(22);
  readonly fps = input(30);
  readonly intro = input(false);
  readonly introDuration = input(750);

  private readonly host = inject<ElementRef<HTMLSpanElement>>(ElementRef);
  private readonly ink = viewChild.required<ElementRef<HTMLSpanElement>>('ink');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private refresh?: () => void;

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => this.mount()));
    effect(() => {
      this.text();
      this.enabled();
      this.fuzzRange();
      this.fps();
      this.baseIntensity();
      this.hoverIntensity();
      this.intro();
      this.introDuration();
      this.zone.runOutsideAngular(() => this.refresh?.());
    });
  }

  private mount(): void {
    const host = this.host.nativeElement;
    const ink = this.ink().nativeElement;
    const canvas = this.canvas().nativeElement;
    const document = host.ownerDocument;
    const view = document.defaultView;
    if (!view?.requestAnimationFrame || !view.matchMedia) return;

    const motion = view.matchMedia('(prefers-reduced-motion: reduce)');
    const forcedColors = view.matchMedia('(forced-colors: active)');
    const events = new AbortController();
    const options = { signal: events.signal };
    let context: CanvasRenderingContext2D | null | undefined;
    let source: CanvasRenderingContext2D | null | undefined;
    let bitmap: FuzzyBitmap | undefined;
    let frame: number | undefined;
    let lastDraw: number | undefined;
    let introElapsed = 0;
    let dirty = true;
    let hovering = false;
    let inView = !view.IntersectionObserver;
    let contextFailed = false;

    const hideCanvas = () => host.removeAttribute('data-fuzzy-active');
    const stop = () => {
      if (frame !== undefined) view.cancelAnimationFrame(frame);
      frame = undefined;
      lastDraw = undefined;
    };
    const staticText = () => !this.enabled() || motion.matches || forcedColors.matches || contextFailed;
    const visible = () => inView && !document.hidden;
    const wake = () => {
      if (staticText()) {
        stop();
        hideCanvas();
      } else if (!visible()) {
        stop();
      } else if (frame === undefined) {
        frame = view.requestAnimationFrame(draw);
      }
    };
    const invalidate = () => {
      dirty = true;
      wake();
    };

    const rebuild = (): boolean => {
      context ??= canvas.getContext('2d');
      source ??= document.createElement('canvas').getContext('2d');
      if (!context || !source) {
        contextFailed = true;
        return false;
      }
      bitmap = rasterizeText(host, ink, source, Math.min(100, Math.max(0, this.fuzzRange())));
      if (!bitmap) return false;

      canvas.width = bitmap.image.width;
      canvas.height = bitmap.image.height;
      canvas.style.width = `${canvas.width / bitmap.ratio}px`;
      canvas.style.height = `${canvas.height / bitmap.ratio}px`;
      canvas.style.inset = `${-bitmap.padding}px auto auto ${-bitmap.padding}px`;
      dirty = false;
      return true;
    };

    const component = this;
    function draw(now: number): void {
      frame = undefined;
      if (staticText() || !visible()) return;
      const interval = 1000 / Math.min(60, Math.max(1, component.fps()));
      const elapsed = lastDraw === undefined ? 0 : now - lastDraw;
      if (!dirty && lastDraw !== undefined && elapsed < interval - 0.25) {
        wake();
        return;
      }

      try {
        if (dirty && !rebuild()) {
          hideCanvas();
          return;
        }
        if (!context || !bitmap) return;

        lastDraw = now;
        const duration = Math.max(0, component.introDuration());
        const opening = component.intro() && introElapsed < duration;
        if (opening) introElapsed = Math.min(duration, introElapsed + elapsed);
        const progress = opening ? introElapsed / duration : 1;
        const noise = Math.max(0, hovering ? component.hoverIntensity() : component.baseIntensity());
        const range = Math.min(100, Math.max(0, component.fuzzRange()));
        const shift = range * Math.min(1, noise + (1 - progress) ** 2);
        drawFuzzyFrame(context, bitmap, shift, 1 + (1 - progress) * 4, 0.35 + progress * 0.65);
        host.setAttribute('data-fuzzy-active', '');
        if (shift > 0 || progress < 1) wake();
        else lastDraw = undefined;
      } catch {
        contextFailed = true;
        hideCanvas();
      }
    }

    const resize = view.ResizeObserver ? new view.ResizeObserver(invalidate) : undefined;
    const intersection = view.IntersectionObserver ? new view.IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      wake();
    }) : undefined;
    const theme = view.MutationObserver ? new view.MutationObserver(invalidate) : undefined;
    theme?.observe(document.documentElement, { attributeFilter: ['class', 'data-theme', 'style'] });
    theme?.observe(host, { attributeFilter: ['class', 'style'] });
    resize?.observe(host);
    intersection?.observe(host);
    document.fonts?.addEventListener('loadingdone', invalidate, options);
    document.fonts?.addEventListener('loadingerror', invalidate, options);
    document.addEventListener('visibilitychange', wake, options);
    view.addEventListener('resize', invalidate, options);
    motion.addEventListener('change', () => {
      if (motion.matches) introElapsed = Math.max(0, this.introDuration());
      invalidate();
    }, options);
    forcedColors.addEventListener('change', invalidate, options);
    host.addEventListener('pointerenter', event => {
      hovering = event.pointerType !== 'touch';
      wake();
    }, options);
    host.addEventListener('pointerleave', () => {
      hovering = false;
      wake();
    }, options);
    canvas.addEventListener('contextlost', () => {
      contextFailed = true;
      wake();
    }, options);
    canvas.addEventListener('contextrestored', () => {
      contextFailed = false;
      invalidate();
    }, options);

    if (motion.matches) introElapsed = Math.max(0, this.introDuration());
    this.refresh = invalidate;
    wake();
    this.destroyRef.onDestroy(() => {
      this.refresh = undefined;
      stop();
      events.abort();
      resize?.disconnect();
      intersection?.disconnect();
      theme?.disconnect();
      hideCanvas();
    });
  }
}
