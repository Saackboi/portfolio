import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, afterNextRender, inject, input, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { SeoService } from '../../core/services/seo.service';
import { createField } from './field';

@Component({
  selector: 'app-not-found-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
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
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');
  private readonly fieldHost = viewChild.required<ElementRef<HTMLElement>>('fieldHost');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  protected readonly showFallback = signal(false);

  constructor() {
    afterNextRender(() => {
      this.heading().nativeElement.focus({ preventScroll: true });

      const host = this.fieldHost().nativeElement;
      const accent = getComputedStyle(host).getPropertyValue('--color-primary').trim() || '#e63946';
      const field = createField(this.canvas().nativeElement, host, {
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
      });

      if (field) {
        this.destroyRef.onDestroy(field.dispose);
      } else {
        this.showFallback.set(true);
      }
    });
  }

  ngOnInit(): void {
    const title = this.route.snapshot.title;
    const description = 'La página que buscas no existe o cambió de dirección en el portfolio de Koji.';

    this.seo.setDescription(description);
    this.seo.setOpenGraph({ title, description });
    this.seo.setRobots('noindex');
    this.destroyRef.onDestroy(() => this.seo.setRobots(null));
  }
}
