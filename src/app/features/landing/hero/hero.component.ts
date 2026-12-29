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
    const canvas = hero.querySelector('.hero__character-canvas');
    const frames = [...(canvas?.querySelectorAll<HTMLImageElement>('.hero__character-frame') ?? [])];

    if (!background || !canvas || !window?.matchMedia || frames.length !== frameFiles.length ||
        frames.some(frame => typeof frame.animate !== 'function' || typeof frame.decode !== 'function')) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let animations: Animation[] = [];
    let phase: 'idle' | 'loading' | 'starting' | 'active' | 'fallback' = 'idle';
    let inViewport = !window.IntersectionObserver;
    let backgroundLoaded = background.complete;
    let destroyed = false;

    const restorePoster = (next: 'idle' | 'fallback' = 'fallback') => {
      canvas.classList.remove('hero__character-canvas--animated');
      const batch = animations;
      animations = [];
      phase = next;
      batch.forEach(animation => animation.cancel());
    };

    const updatePlayback = () => {
      if (phase !== 'active') return;
      const playing = inViewport && !doc.hidden;
      try {
        for (const animation of animations) {
          if (playing && animation.playState !== 'running') animation.play();
          if (!playing && animation.playState === 'running') animation.pause();
        }
      } catch {
        restorePoster();
      }
    };

    const loadFrames = async () => {
      if (phase !== 'idle' || !backgroundLoaded || !inViewport || doc.hidden || motion.matches ||
          this.gsapAnimation.initialSketchVisible()) return;
      phase = 'loading';

      try {
        const sources = frames.map((frame, index) =>
          index === 0 ? frame.getAttribute('src') : frame.dataset['frameSrc']);
        if (sources.some(source => !source?.trim())) {
          restorePoster();
          return;
        }
        frames.slice(1).forEach((frame, index) => { frame.src = sources[index + 1]!; });
        await Promise.all(frames.map(frame => frame.decode()));
      } catch {
        if (!destroyed) restorePoster();
        return;
      }

      if (destroyed) return;
      if (motion.matches) {
        restorePoster('idle');
        return;
      }

      phase = 'starting';
      const batch = animations;
      try {
        frames.forEach((frame, index) => {
          const keyframes = exposures.map(({ file, startMs }) => ({
            offset: startMs / durationMs,
            opacity: file === frameFiles[index] ? 1 : 0,
            easing: 'steps(1, end)'
          }));
          keyframes.push({ ...keyframes[0], offset: 1 });
          const animation = frame.animate(keyframes, { duration: durationMs, iterations: Infinity });
          batch.push(animation);
          // Cancel rejects finished even during startup. Ignore callbacks from a retired batch.
          void animation.finished.catch(() => {
            if (animations === batch) restorePoster();
          });
          animation.pause();
          animation.currentTime = 0;
        });
        batch.forEach(animation => animation.play());
        await Promise.all(batch.map(animation => animation.ready));
        if (animations !== batch) return;

        const startTime = doc.timeline?.currentTime ?? batch[0].startTime;
        if (startTime == null || batch.some(animation => animation.playState !== 'running')) {
          restorePoster();
          return;
        }
        // Release the poster at cel_00, with every opacity track sharing the same clock.
        batch.forEach(animation => { animation.startTime = startTime; });
        phase = 'active';
        updatePlayback();
        if (animations === batch) canvas.classList.add('hero__character-canvas--animated');
      } catch {
        if (animations === batch) restorePoster();
      }
    };

    const sync = () => {
      if (motion.matches) {
        if (phase === 'starting' || phase === 'active') restorePoster('idle');
        return;
      }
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
      restorePoster();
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
