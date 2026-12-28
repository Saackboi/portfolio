import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  inject
} from '@angular/core';
import { IMAGE_LOADER, ImageLoaderConfig, NgOptimizedImage } from '@angular/common';

import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { SectionNavigationService } from '../../../core/services/section-navigation.service';

const CHARACTER_FRAME_ORDER = [0, 5, 6, 4, 2, 3];
const CHARACTER_FRAME_MS = 125;

function heroResponsiveImageLoader(config: ImageLoaderConfig): string {
  if (!config.width) {
    return config.src;
  }
  return config.src.replace(/\.webp$/i, `-${config.width}w.webp`);
}

@Component({
  selector: 'app-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage],
  providers: [{ provide: IMAGE_LOADER, useValue: heroResponsiveImageLoader }],
  templateUrl: './hero.component.html',
  styleUrl: './hero.component.css'
})
export class HeroComponent implements AfterViewInit, OnDestroy {
  protected readonly characterFrames = CHARACTER_FRAME_ORDER.map(
    (frame) => `assets/shared/cel_${frame}.webp`
  );

  private readonly sectionNav = inject(SectionNavigationService);
  private readonly gsapAnimation = inject(GsapAnimationService);
  private readonly host = inject(ElementRef<HTMLElement>);

  private cleanupParallax?: () => void;
  private cleanupCharacter?: () => void;

  ngAfterViewInit(): void {
    const el = this.host.nativeElement;
    const heroSection = el.querySelector('.hero') as HTMLElement | null;

    if (heroSection) {
      // 1. Trigger Cosmic Warp & Hero Float Entrance Animation
      this.gsapAnimation.heroEntrance(el);

      const bgArtwork = el.querySelector('.hero__artwork--bg') as HTMLElement | null;
      const bodyArtwork = el.querySelector('.hero__artwork--body') as HTMLElement | null;
      const errorGlow = el.querySelector('.hero__error-glow') as HTMLElement | null;
      const intro = el.querySelector('.hero__intro') as HTMLElement | null;

      // Optical Multi-Plane Depth Hierarchy
      const layers = [
        ...(bgArtwork ? [{ element: bgArtwork, depth: 10 }] : []),
        ...(intro ? [{ element: intro, depth: 14 }] : []),
        ...(errorGlow ? [{ element: errorGlow, depth: 24 }] : []),
        ...(bodyArtwork ? [{ element: bodyArtwork, depth: 46 }] : [])
      ];

      this.cleanupParallax = this.gsapAnimation.setupParallax(heroSection, layers);
      this.cleanupCharacter = this.setupCharacterLoop(heroSection);
    }
  }

  ngOnDestroy(): void {
    this.cleanupParallax?.();
    this.cleanupCharacter?.();
  }

  private setupCharacterLoop(hero: HTMLElement): (() => void) | undefined {
    const doc = hero.ownerDocument;
    const window = doc.defaultView;
    const background = hero.querySelector<HTMLImageElement>('.hero__artwork-image--bg');
    const control = hero.querySelector<HTMLButtonElement>('.hero__motion-control');
    const frames = [...hero.querySelectorAll<HTMLImageElement>('.hero__character-frame')];

    if (!background || !control || !window?.matchMedia || !frames[0]?.animate) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const animations: Animation[] = [];
    let inViewport = !window.IntersectionObserver;
    let backgroundLoaded = background.complete;
    let startedLoading = false;
    let userPaused = false;
    let destroyed = false;

    const updatePlayback = () => {
      control.hidden = motion.matches || animations.length === 0;

      if (motion.matches) {
        animations.forEach((animation) => animation.cancel());
        return;
      }

      const playing = inViewport && !doc.hidden && !userPaused;
      for (const animation of animations) {
        if (playing && animation.playState !== 'running') animation.play();
        if (!playing && animation.playState === 'running') animation.pause();
      }
    };

    const loadFrames = async () => {
      if (startedLoading || !backgroundLoaded || !inViewport || doc.hidden || motion.matches) return;
      startedLoading = true;

      try {
        await Promise.all(frames.map((frame) => {
          const source = frame.dataset['frameSrc'];
          if (source) frame.src = source;
          return frame.decode();
        }));
      } catch {
        return;
      }

      if (destroyed) return;

      const ascending = frames.map((_, index) => index);
      const cycle = [...ascending, ...ascending.slice(1, -1).reverse()];
      frames.forEach((frame, index) => {
        const keyframes = [...cycle, cycle[0]].map((slot, step) => ({
          offset: step / cycle.length,
          opacity: slot === index ? 1 : 0,
          easing: 'steps(1, end)'
        }));
        animations.push(frame.animate(keyframes, {
          duration: cycle.length * CHARACTER_FRAME_MS,
          iterations: Infinity
        }));
      });
      updatePlayback();
    };

    const sync = () => {
      updatePlayback();
      void loadFrames();
    };
    const onBackgroundLoad = () => {
      backgroundLoaded = true;
      void loadFrames();
    };
    const togglePause = () => {
      userPaused = !userPaused;
      control.textContent = userPaused ? 'Reanudar animación' : 'Pausar animación';
      updatePlayback();
    };
    const observer = window.IntersectionObserver
      ? new window.IntersectionObserver(([entry]) => {
          inViewport = entry.isIntersecting;
          sync();
        })
      : undefined;

    observer?.observe(hero);
    background.addEventListener('load', onBackgroundLoad, { once: true });
    motion.addEventListener('change', sync);
    doc.addEventListener('visibilitychange', sync);
    control.addEventListener('click', togglePause);
    sync();

    return () => {
      destroyed = true;
      observer?.disconnect();
      background.removeEventListener('load', onBackgroundLoad);
      motion.removeEventListener('change', sync);
      doc.removeEventListener('visibilitychange', sync);
      control.removeEventListener('click', togglePause);
      animations.forEach((animation) => animation.cancel());
    };
  }

  goToProjects(event?: Event): void {
    event?.preventDefault();
    if (event?.currentTarget instanceof HTMLElement) {
      this.gsapAnimation.jellyTap(event.currentTarget);
    }
    this.sectionNav.setSection('proyectos');
  }
}
