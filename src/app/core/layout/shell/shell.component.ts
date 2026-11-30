import { Component, DestroyRef, Injector, OnInit, afterNextRender, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { DOCUMENT } from '@angular/common';

import { isReducedMotion } from '../../animations/reduced-motion';
import { PortfolioContentService } from '../../services/portfolio-content.service';
import { TopNavComponent } from '../top-nav/top-nav.component';

export const INITIAL_SKETCH_MIN_DURATION_MS = 900;

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, TopNavComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css'
})
export class ShellComponent implements OnInit {

  private readonly portfolioContent = inject(PortfolioContentService);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  private hasCompletedInitialHandoff = false;

  protected readonly isDetailRoute = signal(false);

  constructor() {
    if (isReducedMotion()) {
      this.removeInitialSketch();
    }
  }

  ngOnInit(): void {
    void this.portfolioContent.load(0);
    this.isDetailRoute.set(this.router.url.startsWith('/projects/'));

    this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(event => {
      const isDetail = (event as NavigationEnd).urlAfterRedirects.startsWith('/projects/');
      this.isDetailRoute.set(isDetail);
      if (isDetail) {
        this.document.defaultView?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
    });
  }

  protected onRouteActivate(): void {
    if (this.hasCompletedInitialHandoff) {
      return;
    }
    this.hasCompletedInitialHandoff = true;

    afterNextRender(
      () => {
        if (isReducedMotion()) {
          this.removeInitialSketch();
          return;
        }

        const elapsed = this.document.defaultView?.performance?.now?.() ?? 0;
        const remainingMs = Math.max(0, INITIAL_SKETCH_MIN_DURATION_MS - elapsed);
        if (remainingMs === 0) {
          this.removeInitialSketch();
          return;
        }

        const timerId = setTimeout(() => {
          this.removeInitialSketch();
        }, remainingMs);

        this.destroyRef.onDestroy(() => clearTimeout(timerId));
      },
      { injector: this.injector }
    );
  }

  private removeInitialSketch(): void {
    this.document.getElementById('initial-loading-sketch')?.remove();
  }

  protected routeAnimation(outlet: RouterOutlet): string {
    if (!outlet?.isActivated) {
      return '';
    }

    return outlet.activatedRouteData?.['animation'] ?? outlet.activatedRoute.snapshot?.routeConfig?.path ?? '';
  }
}
