import { Component, DestroyRef, ElementRef, HostListener, Injector, OnInit, PLATFORM_ID, afterNextRender, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';

import { environment } from '../../../../environments/environment';
import { isReducedMotion } from '../../animations/reduced-motion';
import { GsapAnimationService } from '../../services/gsap-animation.service';
import { PortfolioContentService } from '../../services/portfolio-content.service';
import { SectionNavigationService } from '../../services/section-navigation.service';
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
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly sections = inject(SectionNavigationService);
  private readonly animations = inject(GsapAnimationService);
  private readonly outlet = viewChild(RouterOutlet);
  private readonly navigation = this.router.events.pipe(
    filter(event => event instanceof NavigationEnd),
    takeUntilDestroyed()
  );

  private readonly routeActivation = signal(0);
  private initialExitStarted = false;

  protected readonly isDetailRoute = signal(false);
  protected readonly isPageHidden = signal(false);
  protected readonly showGiftBox = isGiftBoxVisible(environment);
  protected readonly isGiftFocusing = signal(false);
  protected readonly initialSketchVisible = this.animations.initialSketchVisible;

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;
    if (isReducedMotion()) this.removeInitialSketch();

    const motion = this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
    const keepReducedMotion = () => {
      if (motion?.matches) this.removeInitialSketch();
    };
    motion?.addEventListener('change', keepReducedMotion);
    this.destroyRef.onDestroy(() => {
      motion?.removeEventListener('change', keepReducedMotion);
      this.removeInitialSketch();
    });

    afterNextRender(() => {
      this.syncPageVisibility();
      if (this.outlet()?.isActivated && !this.routeActivation()) this.onRouteActivate();
    });

    effect(onCleanup => {
      if (!this.routeActivation() || this.initialExitStarted) return;
      const includesHero = this.sections.activeSection() === 'inicio';
      const sketch = this.document.getElementById('initial-loading-sketch');
      if (!sketch) return;

      let cancelled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const render = afterNextRender(() => {
        const elapsed = this.document.defaultView?.performance.now() ?? 0;
        const remaining = INITIAL_SKETCH_MIN_DURATION_MS - elapsed;
        const introFinished = remaining > 0
          ? new Promise<void>(resolve => { timer = setTimeout(resolve, remaining); })
          : Promise.resolve();
        const candidate = includesHero
          ? this.host.nativeElement.querySelector<HTMLImageElement>('[data-initial-hero-image]')
          : null;
        const backdropPainted = this.waitForBackdrop(candidate);

        // Decoding and the existing intro clock run in parallel. The exit only changes the covering layer.
        void Promise.all([introFinished, backdropPainted]).then(() => {
          if (cancelled || !sketch.isConnected) return;
          this.initialExitStarted = true;
          if (isReducedMotion()) this.removeInitialSketch();
          else this.animations.initialSketchExit(sketch, () => this.removeInitialSketch());
        });
      }, { injector: this.injector });

      onCleanup(() => {
        cancelled = true;
        clearTimeout(timer);
        render.destroy();
      });
    });
  }

  @HostListener('document:visibilitychange')
  protected syncPageVisibility(): void {
    this.isPageHidden.set(this.document.hidden);
  }

  ngOnInit(): void {
    void this.portfolioContent.load(0);
    this.syncDetailRoute();
    this.navigation.subscribe(() => {
      this.syncDetailRoute();
      if (this.isDetailRoute() && isPlatformBrowser(this.platformId)) {
        this.document.defaultView?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
    });
  }

  private syncDetailRoute(): void {
    this.isDetailRoute.set(!!this.route.snapshot.firstChild?.data['project']);
  }

  protected onRouteActivate(): void {
    if (!isPlatformBrowser(this.platformId) || this.initialExitStarted) return;
    this.routeActivation.update(activation => activation + 1);
  }

  private waitForBackdrop(candidate: HTMLImageElement | null): Promise<void> | undefined {
    const view = this.document.defaultView;
    return candidate?.decode?.().catch(() => {}).then(() => {
      if (!candidate.naturalWidth || !view?.requestAnimationFrame) return;
      return new Promise<void>(resolve => {
        view.requestAnimationFrame(() => resolve());
      });
    });
  }

  private removeInitialSketch(): void {
    const sketch = this.document.getElementById('initial-loading-sketch');
    if (sketch) {
      sketch.getAnimations?.().forEach(animation => animation.cancel());
      this.animations.stop(sketch);
      sketch.remove();
    }
    this.animations.finishInitialSketch();
  }

  protected routeAnimation(outlet: RouterOutlet): string {
    if (!outlet?.isActivated) {
      return '';
    }

    return outlet.activatedRouteData?.['animation'] ?? outlet.activatedRoute.snapshot?.routeConfig?.path ?? '';
  }
}
