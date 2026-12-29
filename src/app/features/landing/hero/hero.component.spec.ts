import { afterEach, describe, it, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';

import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { SectionNavigationService } from '../../../core/services/section-navigation.service';
import { HeroComponent } from './hero.component';

function deferred() {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function mockAnimation(ready: Promise<void>) {
  const lifetime = deferred();
  const animation = {
    playState: 'running',
    startTime: 20,
    currentTime: 0,
    ready,
    finished: lifetime.promise,
    play: vi.fn(() => { animation.playState = 'running'; }),
    pause: vi.fn(() => { animation.playState = 'paused'; }),
    cancel: vi.fn(() => {
      animation.playState = 'idle';
      lifetime.reject(new Error('Animation cancelled'));
    })
  };
  return animation;
}

describe('HeroComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function setup() {
    const mockGsapAnimation = {
      initialSketchVisible: () => false,
      isReducedMotion: vi.fn(() => false),
      heroEntrance: vi.fn(),
      setupParallax: vi.fn(() => vi.fn()),
      jellyTap: vi.fn()
    };

    const mockSectionNav = {
      setSection: vi.fn()
    };

    await TestBed.configureTestingModule({
      imports: [HeroComponent],
      providers: [
        { provide: GsapAnimationService, useValue: mockGsapAnimation },
        { provide: SectionNavigationService, useValue: mockSectionNav }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(HeroComponent);
    fixture.detectChanges();

    return { fixture, mockGsapAnimation, mockSectionNav };
  }

  async function prepareLoop() {
    vi.stubGlobal('matchMedia', undefined);
    const { fixture } = await setup();
    const hero = (fixture.nativeElement as HTMLElement).querySelector('section.hero')!;
    const canvas = hero.querySelector('.hero__character-canvas')!;
    const frames = [...canvas.querySelectorAll<HTMLImageElement>('.hero__character-frame')];
    const decoded = deferred();
    const ready = deferred();
    const animations: ReturnType<typeof mockAnimation>[] = [];
    const animate = vi.fn((_keyframes: Keyframe[], _options: KeyframeAnimationOptions) => {
      const animation = mockAnimation(ready.promise);
      animations.push(animation);
      return animation;
    });
    const decode = vi.fn(() => decoded.promise);
    frames.forEach(frame => Object.assign(frame, { animate, decode }));
    const motion = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', () => motion);
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(hero.querySelector<HTMLImageElement>('.hero__artwork-image--bg')!, 'complete', 'get')
      .mockReturnValue(true);
    const start = () => fixture.componentInstance.ngAfterViewInit();
    return { fixture, frames, motion, decoded, ready, animations, animate, decode, start,
      isAnimated: () => canvas.classList.contains('hero__character-canvas--animated') };
  }

  it('renders hero headline, LCP background image, and CTA visible immediately without loader blocking', async () => {
    const { fixture, mockGsapAnimation } = await setup();
    const el = fixture.nativeElement as HTMLElement;

    const hero = el.querySelector('section.hero') as HTMLElement | null;
    const bgImg = el.querySelector('.hero__artwork-image--bg') as HTMLImageElement | null;
    const headline = el.querySelector('.hero__title') as HTMLElement | null;
    const cta = el.querySelector('.hero__cta-link') as HTMLElement | null;

    expect(hero).toBeTruthy();
    expect(bgImg).toBeTruthy();
    expect(bgImg?.getAttribute('src')).toBe('assets/shared/escenario.webp');
    expect(bgImg?.getAttribute('fetchpriority')).toBe('high');
    expect(headline?.textContent).toContain('KEVIN SÁNCHEZ');
    expect(cta).toBeTruthy();
    expect(getComputedStyle(hero!).opacity).not.toBe('0');
    expect(mockGsapAnimation.heroEntrance).toHaveBeenCalledTimes(1);
  });

  it('keeps hero content visible immediately when prefers-reduced-motion is active', async () => {
    const loop = await prepareLoop();
    const { fixture } = loop;
    loop.motion.matches = true;
    loop.start();
    const el = fixture.nativeElement as HTMLElement;

    const hero = el.querySelector('section.hero') as HTMLElement | null;
    const intro = el.querySelector('.hero__intro') as HTMLElement | null;
    const frames = [...el.querySelectorAll<HTMLImageElement>('.hero__character-frame')];

    expect(hero).toBeTruthy();
    expect(intro).toBeTruthy();
    expect(getComputedStyle(hero!).display).not.toBe('none');
    expect(getComputedStyle(intro!).opacity).not.toBe('0');
    const [poster, ...animationFrames] = frames;
    expect(poster.getAttribute('src')).toBe('assets/shared/koji-glitch/cel_00.webp');
    expect(poster.width).toBe(1024);
    expect(poster.height).toBe(1536);
    expect(animationFrames.every((frame) => !frame.hasAttribute('src'))).toBe(true);
    expect(animationFrames.map((frame) => frame.dataset['frameSrc'])).toEqual(
      Array.from({ length: 14 }, (_, index) =>
        `assets/shared/koji-glitch/cel_${String(index + 1).padStart(2, '0')}.webp`
      )
    );
    expect(loop.decode).not.toHaveBeenCalled();
    expect(loop.isAnimated()).toBe(false);
  });

  it('plays the 17 exposures at their authored times with exactly one visible frame', async () => {
    const { start, animate, decoded, ready, isAnimated, animations } = await prepareLoop();
    start();
    expect(isAnimated()).toBe(false);
    expect(animate).not.toHaveBeenCalled();
    decoded.resolve();
    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(15));
    expect(isAnimated()).toBe(false);
    expect(animations.every(animation => animation.play.mock.calls.length === 1)).toBe(true);
    ready.resolve();
    await vi.waitFor(() => expect(isAnimated()).toBe(true));
    expect(new Set(animations.map(animation => animation.startTime)).size).toBe(1);
    for (const [keyframes, options] of animate.mock.calls) {
      expect(options.duration).toBe(6080);
      expect(options.iterations).toBe(Infinity);
      expect(keyframes).toHaveLength(18);
      expect(keyframes.map(({ offset }) => Math.round(offset! * 6080))).toEqual([
        0, 1500, 1583, 1666, 1749, 1832, 1915, 1998, 3648, 3748, 4198, 4298,
        4698, 4781, 4864, 4947, 5030, 6080
      ]);
    }
    const visibleByExposure = Array.from({ length: 18 }, (_, exposure) =>
      animate.mock.calls.flatMap(([keyframes], index) => keyframes[exposure]['opacity'] === 1 ? [index] : [])
    );
    expect(visibleByExposure).toEqual(
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 7, 11, 12, 13, 14, 0, 0].map((cel) => [cel])
    );
  });

  it('keeps the poster if one image fails to decode', async () => {
    const { frames, animate, decoded, isAnimated, start } = await prepareLoop();
    frames[3].decode = () => Promise.reject(new Error('Invalid frame'));
    start();
    decoded.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(isAnimated()).toBe(false);
    expect(animate).not.toHaveBeenCalled();
  });

  it('keeps the poster if a frame source is missing', async () => {
    const { frames, decode, animate, isAnimated, start } = await prepareLoop();
    delete frames[2].dataset['frameSrc'];
    start();
    expect(isAnimated()).toBe(false);
    expect(decode).not.toHaveBeenCalled();
    expect(animate).not.toHaveBeenCalled();
  });

  it('keeps the poster when WAAPI is unavailable', async () => {
    const { frames, decode, isAnimated, start } = await prepareLoop();
    Object.defineProperty(frames[0], 'animate', { value: undefined });
    start();
    expect(isAnimated()).toBe(false);
    expect(decode).not.toHaveBeenCalled();
  });

  it.each(['create', 'play', 'ready'])('cancels partial playback if WAAPI fails at %s', async failure => {
    const { frames, animations, decoded, ready, isAnimated, start } = await prepareLoop();
    if (failure === 'create') {
      frames[3].animate = () => { throw new Error('Creation failed'); };
    } else if (failure === 'play') {
      const animate = frames[3].animate;
      frames[3].animate = (keyframes, options) => {
        const animation = animate(keyframes, options);
        animation.play = () => { throw new Error('Start failed'); };
        return animation;
      };
    }
    start();
    decoded.resolve();
    await vi.waitFor(() => expect(animations).toHaveLength(failure === 'create' ? 3 : 15));
    if (failure === 'ready') ready.reject(new Error('Playback unavailable'));
    await vi.waitFor(() => expect(animations.every(animation => animation.cancel.mock.calls.length === 1)).toBe(true));
    expect(isAnimated()).toBe(false);
  });

  it.each(['cancel', 'reduced motion'])('falls back to the poster after playback on %s', async reason => {
    const { decoded, ready, animations, motion, isAnimated, start } = await prepareLoop();
    start();
    decoded.resolve();
    ready.resolve();
    await vi.waitFor(() => expect(isAnimated()).toBe(true));
    if (reason === 'cancel') animations[5].cancel();
    else {
      motion.matches = true;
      motion.dispatchEvent(new Event('change'));
    }
    await vi.waitFor(() => expect(isAnimated()).toBe(false));
    expect(animations.every(animation => animation.playState === 'idle')).toBe(true);
  });

  it('keeps the poster when reduced motion interrupts a pending start', async () => {
    const { decoded, ready, animations, motion, isAnimated, start } = await prepareLoop();
    start();
    decoded.resolve();
    await vi.waitFor(() => expect(animations).toHaveLength(15));
    motion.matches = true;
    motion.dispatchEvent(new Event('change'));
    ready.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(isAnimated()).toBe(false);
    expect(animations.every(animation => animation.playState === 'idle')).toBe(true);
  });
});
