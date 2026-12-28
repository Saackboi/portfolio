import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, afterNextRender, inject, input, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { SeoService } from '../../core/services/seo.service';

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
  readonly title = input('Page not found');
  readonly message = input("This page doesn't exist or has moved.");
  readonly homeLabel = input('Back to home');
  readonly homeHref = input('/');
  readonly theme = input<'dark' | 'light'>('dark');

  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus({ preventScroll: true }));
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
