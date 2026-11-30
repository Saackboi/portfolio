import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { DOCUMENT } from '@angular/common';

import { isReducedMotion } from '../../animations/reduced-motion';
import { PortfolioContentService } from '../../services/portfolio-content.service';
import { BrandEntranceComponent } from '../brand-entrance/brand-entrance.component';
import { TopNavComponent } from '../top-nav/top-nav.component';

export const BRAND_ENTRANCE_MAX_DURATION_MS = 900;

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, TopNavComponent, BrandEntranceComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css'
})
export class ShellComponent implements OnInit {

  private readonly portfolioContent = inject(PortfolioContentService);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private hasStartedBrandEntrance = false;

  protected readonly isDetailRoute = signal(false);
  protected readonly showBrandEntrance = signal(false);

  ngOnInit(): void {
    void this.portfolioContent.load(0);
    this.isDetailRoute.set(this.router.url.startsWith('/projects/'));
    this.startBrandEntranceOnce();

    this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(event => {
      const isDetail = (event as NavigationEnd).urlAfterRedirects.startsWith('/projects/');
      this.isDetailRoute.set(isDetail);
      if (isDetail) {
        this.document.defaultView?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
    });
  }

  private startBrandEntranceOnce(): void {
    if (this.hasStartedBrandEntrance || isReducedMotion()) {
      return;
    }

    this.hasStartedBrandEntrance = true;
    this.showBrandEntrance.set(true);

    const timerId = setTimeout(() => {
      this.showBrandEntrance.set(false);
    }, BRAND_ENTRANCE_MAX_DURATION_MS);

    this.destroyRef.onDestroy(() => clearTimeout(timerId));
  }

  protected routeAnimation(outlet: RouterOutlet): string {
    if (!outlet?.isActivated) {
      return '';
    }

    return outlet.activatedRouteData?.['animation'] ?? outlet.activatedRoute.snapshot?.routeConfig?.path ?? '';
  }
}
