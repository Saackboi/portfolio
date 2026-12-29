import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  PLATFORM_ID,
  effect,
  inject
} from '@angular/core';
import { IMAGE_LOADER, ImageLoaderConfig, NgOptimizedImage, isPlatformBrowser } from '@angular/common';

import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { SectionNavigationService } from '../../../core/services/section-navigation.service';
import { FuzzyTextComponent } from '../../../shared/fuzzy-text/fuzzy-text.component';
import { HERO_CHARACTER_TIMELINE } from './hero-character.timeline';

const { exposures, durationMs, width, height } = HERO_CHARACTER_TIMELINE;
const frameFiles = [...new Set(exposures.map(({ file }) => file))];

function heroResponsiveImageLoader(config: ImageLoaderConfig): string {
  if (!config.width) {
    return config.src;
  }
  return config.src.replace(/\.webp$/i, `-${config.width}w.webp`);
}

@Component({
  selector: 'app-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, FuzzyTextComponent],
  providers: [{ provide: IMAGE_LOADER, useValue: heroResponsiveImageLoader }],
  templateUrl: './hero.component.html',
  styleUrl: './hero.component.css'
})
export class HeroComponent implements AfterViewInit, OnDestroy {
  protected readonly characterFrames = frameFiles.map((file) => `assets/shared/koji-glitch/${file}`);
  protected readonly characterWidth = width;
  protected readonly characterHeight = height;

  private readonly sectionNav = inject(SectionNavigationService);
  private readonly gsapAnimation = inject(GsapAnimationService);
  protected readonly initialSketchVisible = this.gsapAnimation.initialSketchVisible;
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly injector = inject(Injector);

  private cleanupParallax?: () => void;
  private cleanupCharacter?: () => void;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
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
    this.gsapAnimation.stop?.(this.host.nativeElement);
    this.cleanupParallax?.();
    this.cleanupCharacter?.();
  }

  private setupCharacterLoop(hero: HTMLElement): (() => void) | undefined {
    const doc = hero.ownerDocument;
    const window = doc.defaultView;
    const background = hero.querySelector<HTMLImageElement>('.hero__artwork-image--bg');
    const frames = [...hero.querySelectorAll<HTMLImageElement>('.hero__character-frame')];

    if (!background || !window?.matchMedia || !frames[0]?.animate) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const animations: Animation[] = [];
    let inViewport = !window.IntersectionObserver;
    let backgroundLoaded = background.complete;
    let startedLoading = false;
    let destroyed = false;

    const updatePlayback = () => {
      if (motion.matches) {
        animations.forEach((animation) => animation.cancel());
        return;
      }

      const playing = inViewport && !doc.hidden;
      for (const animation of animations) {
        if (playing && animation.playState !== 'running') animation.play();
        if (!playing && animation.playState === 'running') animation.pause();
      }
    };

    const loadFrames = async () => {
      if (startedLoading || !backgroundLoaded || !inViewport || doc.hidden || motion.matches ||
          this.gsapAnimation.initialSketchVisible()) return;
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

      frames.forEach((frame, index) => {
        const keyframes = exposures.map(({ file, startMs }) => ({
          offset: startMs / durationMs,
          opacity: file === frameFiles[index] ? 1 : 0,
          easing: 'steps(1, end)'
        }));
        keyframes.push({ ...keyframes[0], offset: 1 });
        animations.push(frame.animate(keyframes, {
          duration: durationMs,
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
    const startup = effect(() => {
      if (!this.gsapAnimation.initialSketchVisible()) sync();
    }, { injector: this.injector });
    sync();

    return () => {
      destroyed = true;
      startup.destroy();
      observer?.disconnect();
      background.removeEventListener('load', onBackgroundLoad);
      motion.removeEventListener('change', sync);
      doc.removeEventListener('visibilitychange', sync);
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
