import { Component, DestroyRef, HostListener, Injector, OnInit, PLATFORM_ID, afterNextRender, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';

import { environment } from '../../../../environments/environment';
import { isReducedMotion } from '../../animations/reduced-motion';
import { PortfolioContentService } from '../../services/portfolio-content.service';
import { GiftBoxComponent } from '../../../features/scenes/gift-box/gift-box.component';
import { isGiftBoxVisible } from '../../../features/scenes/gift-box/gift-box-config';
import { TopNavComponent } from '../top-nav/top-nav.component';

export const INITIAL_SKETCH_MIN_DURATION_MS = 900;

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, TopNavComponent, GiftBoxComponent],
  host: {
    '[class.motion-page-hidden]': 'isPageHidden()',
    '[class.gift-widget-enabled]': 'showGiftBox'
  },
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css'
})
export class ShellComponent implements OnInit {
  private readonly portfolioContent = inject(PortfolioContentService);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly navigation = this.router.events.pipe(
    filter(event => event instanceof NavigationEnd),
    takeUntilDestroyed()
  );

  private hasCompletedInitialHandoff = false;

  protected readonly isDetailRoute = signal(false);
  protected readonly isPageHidden = signal(false);
  protected readonly showGiftBox = isGiftBoxVisible(environment);
  protected readonly isGiftFocusing = signal(false);

  constructor() {
    if (isPlatformBrowser(this.platformId) && isReducedMotion()) {
      this.removeInitialSketch();
    }
    afterNextRender(() => this.syncPageVisibility());
  }

  @HostListener('document:visibilitychange')
  protected syncPageVisibility(): void {
    this.isPageHidden.set(this.document.hidden);
  }

  ngOnInit(): void {
    void this.portfolioContent.load(0);
    this.navigation.subscribe(() => {
      const isDetail = this.route.firstChild?.snapshot.routeConfig?.path === 'projects/:slug';
      this.isDetailRoute.set(isDetail);
      if (isDetail && isPlatformBrowser(this.platformId)) {
        this.document.defaultView?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
    });
  }

  protected onRouteActivate(): void {
    if (!isPlatformBrowser(this.platformId) || this.hasCompletedInitialHandoff) {
      return;
    }
    this.hasCompletedInitialHandoff = true;

    afterNextRender(() => {
      const elapsed = this.document.defaultView?.performance.now() ?? 0;
      const remainingMs = INITIAL_SKETCH_MIN_DURATION_MS - elapsed;
      if (isReducedMotion() || remainingMs <= 0) {
        this.removeInitialSketch();
        return;
      }

      const timerId = setTimeout(() => this.removeInitialSketch(), remainingMs);
      this.destroyRef.onDestroy(() => clearTimeout(timerId));
    }, { injector: this.injector });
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
