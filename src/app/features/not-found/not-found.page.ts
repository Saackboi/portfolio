import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit,
  afterNextRender, effect, inject, input, signal, viewChild
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { GsapAnimationService } from '../../core/services/gsap-animation.service';
import { SeoService } from '../../core/services/seo.service';
import { FuzzyTextComponent } from '../../shared/fuzzy-text/fuzzy-text.component';
import { createField } from './field';

@Component({
  selector: 'app-not-found-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FuzzyTextComponent],
  templateUrl: './not-found.page.html',
  styleUrl: './not-found.page.css'
})
export class NotFoundPage implements OnInit {
  readonly code = input('404');
  readonly title = input('Página no encontrada');
  readonly message = input('Esta página no existe o se ha movido.');
  readonly homeLabel = input('Volver al inicio');
  readonly homeHref = input('/');
  readonly theme = input<'dark' | 'light'>('dark');

  private readonly seo = inject(SeoService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');
  private readonly fieldHost = viewChild.required<ElementRef<HTMLElement>>('fieldHost');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  protected readonly fieldReady = signal(false);
  protected readonly initialSketchVisible = inject(GsapAnimationService).initialSketchVisible;

  constructor() {
    afterNextRender(() => {
      this.heading().nativeElement.focus({ preventScroll: true });
      this.startField();
    });
  }

  ngOnInit(): void {
    this.seo.setNotFound();
  }

  private startField(): void {
    const host = this.fieldHost().nativeElement;
    const canvas = this.canvas().nativeElement;
    const motion = host.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!motion) return;

    const reducedMotion = signal(motion.matches);
    const syncMotion = () => reducedMotion.set(motion.matches);
    motion.addEventListener('change', syncMotion);
    this.destroyRef.onDestroy(() => motion.removeEventListener('change', syncMotion));

    effect(onCleanup => {
      if (this.initialSketchVisible() || reducedMotion()) return;

      const accent = getComputedStyle(host).getPropertyValue('--color-primary').trim() || '#e63946';
      const field = createField(canvas, host, {
        code: this.code(),
        accent,
        theme: this.theme(),
        density: 1,
        particleSize: 1,
        depth: 1,
        tilt: 1,
        drift: 1,
        dissolve: 0.8,
        cursorForce: 1,
        cursorRadius: 1,
        intro: true,
        fontFamily: 'Geist, Inter, "Helvetica Neue", Arial, sans-serif',
        fontWeight: 500,
        thickness: 1
      }, () => this.fieldReady.set(true));
      if (!field) return;

      const fallback = () => {
        this.fieldReady.set(false);
        field.dispose();
      };
      canvas.addEventListener('webglcontextlost', fallback, { once: true });
      onCleanup(() => {
        canvas.removeEventListener('webglcontextlost', fallback);
        fallback();
      });
    }, { injector: this.injector });
  }
}
