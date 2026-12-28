import { afterEach, describe, it, expect, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';

import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { SectionNavigationService } from '../../../core/services/section-navigation.service';
import { HeroComponent } from './hero.component';

describe('HeroComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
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
    const pauseButton = el.querySelector<HTMLButtonElement>('.hero__motion-control');

    expect(hero).toBeTruthy();
    expect(intro).toBeTruthy();
    expect(getComputedStyle(hero!).display).not.toBe('none');
    expect(getComputedStyle(intro!).opacity).not.toBe('0');
    expect(frames.map((frame) => frame.getAttribute('src'))).toEqual([
      'assets/shared/cel_0.webp', null, null, null, null, null
    ]);
    expect(pauseButton?.hidden).toBe(true);
  });
});
