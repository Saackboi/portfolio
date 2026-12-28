import { isPlatformBrowser } from '@angular/common';
import { Injectable, NgZone, PLATFORM_ID, inject } from '@angular/core';
import {
  ParallaxLayer,
  animateAboutEntrance,
  animateCarouselSlide,
  animateDeskEntrance,
  animateHeroEntrance,
  animateModalClose,
  animateModalOpen,
  animateProjectZoom,
  animateScreenEnter,
  comicPop,
  isReducedMotion,
  jellyTap,
  retroJitter,
  setupParallax
} from '../animations';

export type { ParallaxLayer };

@Injectable({ providedIn: 'root' })
export class GsapAnimationService {
  private readonly ngZone = inject(NgZone);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  isReducedMotion(): boolean {
    return this.isBrowser && isReducedMotion();
  }

  screenEnter(container: HTMLElement): void {
    if (!this.isBrowser) return;
    this.ngZone.runOutsideAngular(() => animateScreenEnter(container));
  }

  heroEntrance(container: HTMLElement): void {
    if (!this.isBrowser) return;
    this.ngZone.runOutsideAngular(() => animateHeroEntrance(container));
  }

  aboutEntrance(container: HTMLElement): void {
    if (!this.isBrowser) return;
    this.ngZone.runOutsideAngular(() => animateAboutEntrance(container));
  }

  deskEntrance(container: HTMLElement): void {
    if (!this.isBrowser) return;
    this.ngZone.runOutsideAngular(() => animateDeskEntrance(container));
  }

  comicPop(element: HTMLElement, delay = 0): void {
    if (!this.isBrowser) return;
    this.ngZone.runOutsideAngular(() => comicPop(element, delay));
  }

  jellyTap(element: HTMLElement): void {
    if (!this.isBrowser) return;
    this.ngZone.runOutsideAngular(() => jellyTap(element));
  }

  retroJitter(element: HTMLElement): void {
    if (!this.isBrowser) return;
    this.ngZone.runOutsideAngular(() => retroJitter(element));
  }

  modalOpen(overlay: HTMLElement, dialog: HTMLElement): void {
    if (!this.isBrowser) return;
    this.ngZone.runOutsideAngular(() => animateModalOpen(overlay, dialog));
  }

  modalClose(overlay: HTMLElement, dialog: HTMLElement, onComplete: () => void): void {
    if (!this.isBrowser) {
      onComplete();
      return;
    }
    this.ngZone.runOutsideAngular(() => animateModalClose(overlay, dialog, onComplete));
  }

  setupParallax(container: HTMLElement, layers: ParallaxLayer[]): () => void {
    if (!this.isBrowser) return () => {};
    let cleanup: () => void = () => {};
    this.ngZone.runOutsideAngular(() => {
      cleanup = setupParallax(container, layers);
    });
    return cleanup;
  }

  carouselSlide(track: HTMLElement, direction: number = 1): void {
    if (!this.isBrowser) return;
    this.ngZone.runOutsideAngular(() => animateCarouselSlide(track, direction));
  }

  projectZoom(
    card: HTMLElement,
    blackout: HTMLElement,
    viewport: HTMLElement | null,
    onComplete: () => void
  ): void {
    if (!this.isBrowser) {
      onComplete();
      return;
    }
    this.ngZone.runOutsideAngular(() => animateProjectZoom(card, blackout, viewport, onComplete));
  }
}
