import { Injectable, NgZone, PLATFORM_ID, inject, signal } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import gsap from 'gsap';
import type { ModalMotion } from '../animations/modal.animation';
import {
  ParallaxLayer,
  animateAboutEntrance,
  animateCarouselSlide,
  animateDeskEntrance,
  animateHeroEntrance,
  animateInitialSketchExit,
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
  private readonly document = inject(DOCUMENT);
  private readonly scopes = new WeakMap<HTMLElement, gsap.Context>();
  private readonly sketchVisible = signal(!!this.document.getElementById('initial-loading-sketch'));
  readonly initialSketchVisible = this.sketchVisible.asReadonly();

  finishInitialSketch(): void {
    if (!this.sketchVisible()) return;
    const view = this.document.defaultView;
    if (!view?.requestAnimationFrame) {
      this.sketchVisible.set(false);
      return;
    }
    // Give the revealed route a frame before starting optional frame sequences and the gift renderer.
    this.ngZone.runOutsideAngular(() => view.requestAnimationFrame(() => this.sketchVisible.set(false)));
  }

  stop(scope: HTMLElement): void {
    this.ngZone.runOutsideAngular(() => {
      this.scopes.get(scope)?.revert();
      this.scopes.delete(scope);
    });
  }

  private animate(scope: HTMLElement, setup: () => void, replace = true): boolean {
    if (!this.isBrowser || !scope.ownerDocument.defaultView) return false;
    if (replace) this.stop(scope);
    return this.ngZone.runOutsideAngular(() => {
      const context = this.scopes.get(scope) ?? gsap.context(() => {}, scope);
      this.scopes.set(scope, context);
      try {
        context.add(setup);
        return true;
      } catch {
        this.stop(scope);
        return false;
      }
    });
  }

  isReducedMotion(): boolean {
    return this.isBrowser && isReducedMotion();
  }

  screenEnter(container: HTMLElement): void {
    if (!this.isBrowser) return;
    this.ngZone.runOutsideAngular(() => animateScreenEnter(container));
  }

  heroEntrance(container: HTMLElement): void {
    this.animate(container, () => animateHeroEntrance(container));
  }

  initialSketchExit(sketch: HTMLElement, onComplete: () => void): void {
    const done = () => this.ngZone.run(onComplete);
    if (!this.animate(sketch, () => animateInitialSketchExit(sketch, done))) done();
  }

  aboutEntrance(container: HTMLElement): void {
    this.animate(container, () => animateAboutEntrance(container));
  }

  deskEntrance(container: HTMLElement): void {
    this.animate(container, () => animateDeskEntrance(container));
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

  modalOpen(overlay: HTMLElement, dialog: HTMLElement, motion?: ModalMotion): void {
    this.animate(overlay, () => animateModalOpen(overlay, dialog, motion));
  }

  modalClose(
    overlay: HTMLElement,
    dialog: HTMLElement,
    onComplete: () => void,
    motion?: ModalMotion
  ): void {
    const done = () => this.ngZone.run(onComplete);
    if (!this.animate(overlay, () => animateModalClose(overlay, dialog, done, motion), false)) done();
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
    this.animate(track, () => animateCarouselSlide(track, direction));
  }

  projectZoom(
    card: HTMLElement,
    blackout: HTMLElement,
    viewport: HTMLElement | null,
    onComplete: () => void
  ): void {
    const done = () => this.ngZone.run(onComplete);
    if (!this.animate(card, () => animateProjectZoom(card, blackout, viewport, done))) done();
  }
}
