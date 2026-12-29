import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, afterNextRender, inject, input, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { GsapAnimationService } from '../../core/services/gsap-animation.service';
import { SeoService } from '../../core/services/seo.service';
import { FuzzyTextComponent } from '../../shared/fuzzy-text/fuzzy-text.component';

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
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');
  protected readonly initialSketchVisible = inject(GsapAnimationService).initialSketchVisible;

  constructor() {
    afterNextRender(() => {
      this.heading().nativeElement.focus({ preventScroll: true });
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
