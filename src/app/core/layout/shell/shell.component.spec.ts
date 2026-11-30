import { afterEach, describe, it, expect, vi } from 'vitest';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { PortfolioContentService } from '../../services/portfolio-content.service';
import { BRAND_ENTRANCE_MAX_DURATION_MS, ShellComponent } from './shell.component';

@Component({ standalone: true, template: '<p>dummy</p>' })
class DummyRouteComponent {}

describe('ShellComponent', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia
    });
  });

  function mockReducedMotion(matches: boolean): void {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)' ? matches : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn()
      }))
    });
  }

  async function setup(options?: { reducedMotion?: boolean; cmsLoading?: boolean }) {
    mockReducedMotion(options?.reducedMotion ?? false);

    const loadingSignal = signal(options?.cmsLoading ?? true);
    const mockPortfolioContent = {
      loading: loadingSignal.asReadonly(),
      projects: signal([]).asReadonly(),
      techStack: signal([]).asReadonly(),
      error: signal<string | null>(null).asReadonly(),
      load: vi.fn().mockResolvedValue(undefined)
    };

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'other', component: DummyRouteComponent }
        ]),
        { provide: PortfolioContentService, useValue: mockPortfolioContent }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    const router = TestBed.inject(Router);
    fixture.detectChanges();

    return { fixture, router, loadingSignal, mockPortfolioContent };
  }

  it('renders top-nav and main outlet immediately while CMS content is still loading', async () => {
    const { fixture, mockPortfolioContent } = await setup({ cmsLoading: true });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-top-nav')).toBeTruthy();
    expect(el.querySelector('main router-outlet')).toBeTruthy();
    expect(el.querySelector('app-loading-sketch')).toBeNull();
    expect(mockPortfolioContent.load).toHaveBeenCalledWith(0);
  });

  it('shows non-occlusive brand entrance without waiting for CMS and removes it within 900ms', async () => {
    vi.useFakeTimers();
    expect(BRAND_ENTRANCE_MAX_DURATION_MS).toBeLessThanOrEqual(900);

    const { fixture } = await setup({ cmsLoading: true, reducedMotion: false });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-brand-entrance')).toBeTruthy();
    expect(el.querySelector('app-top-nav')).toBeTruthy();
    expect(el.querySelector('main router-outlet')).toBeTruthy();

    vi.advanceTimersByTime(BRAND_ENTRANCE_MAX_DURATION_MS);
    fixture.detectChanges();

    expect(el.querySelector('app-brand-entrance')).toBeNull();
  });

  it('does not restart brand entrance on route changes while shell persists', async () => {
    vi.useFakeTimers();

    const { fixture, router } = await setup({ reducedMotion: false });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-brand-entrance')).toBeTruthy();

    vi.advanceTimersByTime(BRAND_ENTRANCE_MAX_DURATION_MS);
    fixture.detectChanges();
    expect(el.querySelector('app-brand-entrance')).toBeNull();

    await router.navigateByUrl('/other');
    fixture.detectChanges();

    expect(el.querySelector('app-brand-entrance')).toBeNull();
  });

  it('skips animated brand entrance immediately when prefers-reduced-motion is active', async () => {
    const { fixture } = await setup({ reducedMotion: true, cmsLoading: true });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-brand-entrance')).toBeNull();
    expect(el.querySelector('app-top-nav')).toBeTruthy();
    expect(el.querySelector('main router-outlet')).toBeTruthy();
  });
});
