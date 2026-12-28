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
    expect(poster.getAttribute('src')).toBe('assets/shared/cel_0.webp');
    expect(animationFrames.every((frame) => !frame.hasAttribute('src'))).toBe(true);
    expect(animationFrames.map((frame) => frame.dataset['frameSrc'])).toEqual(
      [7, 8, 5, 9, 10, 6, 11, 4, 14, 2, 12, 13, 3].map((frame) => `assets/shared/cel_${frame}.webp`)
    );
  });

  it('runs the 26-step character loop at eight frames per second', async () => {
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

    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(14));
    for (const [keyframes, options] of animate.mock.calls) {
      expect(options.duration).toBe(3250);
      expect(options.iterations).toBe(Infinity);
      expect(keyframes).toHaveLength(27);
      expect(keyframes[1].offset).toBeCloseTo(125 / 3250);
    }
  });
});
