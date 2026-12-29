import { afterEach, describe, it, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';

import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { SectionNavigationService } from '../../../core/services/section-navigation.service';
import { HeroComponent } from './hero.component';

describe('HeroComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function setup(options?: { reducedMotion?: boolean }) {
    const mockGsapAnimation = {
      initialSketchVisible: () => false,
      isReducedMotion: vi.fn(() => options?.reducedMotion ?? false),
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
    const { fixture } = await setup({ reducedMotion: true });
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
  });

  it('plays the 17 exposures at their authored times with exactly one visible frame', async () => {
    vi.stubGlobal('matchMedia', undefined);
    const { fixture } = await setup();
    const hero = (fixture.nativeElement as HTMLElement).querySelector('section.hero')!;
    const animate = vi.fn((_keyframes: Keyframe[], _options: KeyframeAnimationOptions) => ({
      playState: 'running',
      cancel: vi.fn()
    }));

    for (const frame of hero.querySelectorAll<HTMLImageElement>('.hero__character-frame')) {
      Object.assign(frame, { animate, decode: vi.fn().mockResolvedValue(undefined) });
    }
    vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(hero.querySelector<HTMLImageElement>('.hero__artwork-image--bg')!, 'complete', 'get')
      .mockReturnValue(true);

    fixture.componentInstance.ngAfterViewInit();

    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(15));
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
});
