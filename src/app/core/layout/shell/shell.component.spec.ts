import { afterEach, describe, it, expect, vi } from 'vitest';
import { Component, PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { PortfolioContentService } from '../../services/portfolio-content.service';
import { INITIAL_SKETCH_MIN_DURATION_MS, ShellComponent } from './shell.component';

@Component({ standalone: true, template: '<p>dummy</p>' })
class DummyRouteComponent {}

describe('ShellComponent', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.getElementById('initial-loading-sketch')?.remove();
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

  function appendInitialSketch(): HTMLElement {
    document.getElementById('initial-loading-sketch')?.remove();
    const el = document.createElement('div');
    el.id = 'initial-loading-sketch';
    document.body.appendChild(el);
    return el;
  }

  async function setup(options?: {
    reducedMotion?: boolean;
    cmsLoading?: boolean;
    perfNow?: number;
    withInitialSketch?: boolean;
    platform?: 'browser' | 'server';
  }) {
    mockReducedMotion(options?.reducedMotion ?? false);
    if (options?.perfNow !== undefined) {
      vi.spyOn(performance, 'now').mockReturnValue(options.perfNow);
    }
    if (options?.withInitialSketch) {
      appendInitialSketch();
    }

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
        { provide: PLATFORM_ID, useValue: options?.platform ?? 'browser' },
        { provide: PortfolioContentService, useValue: mockPortfolioContent }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    const router = TestBed.inject(Router);
    fixture.detectChanges();

    return { fixture, router, loadingSignal, mockPortfolioContent };
  }

  it('renders top-nav and main outlet immediately without duplicate app-loading-sketch while CMS loads', async () => {
    const { fixture, mockPortfolioContent } = await setup({ cmsLoading: true });
    const el = fixture.nativeElement as HTMLElement;

    expect(mockPortfolioContent.load).toHaveBeenCalledWith(0);
    expect(el.querySelector('app-loading-sketch')).toBeNull();
    expect(el.querySelector('app-top-nav')).toBeTruthy();
    expect(el.querySelector('main router-outlet')).toBeTruthy();
  });

  it('waits for the route render and the remaining navigation time, even while CMS is still loading', async () => {
    vi.useFakeTimers();
    expect(INITIAL_SKETCH_MIN_DURATION_MS).toBe(900);
    const { fixture, router } = await setup({
      cmsLoading: true,
      reducedMotion: false,
      perfNow: 200,
      withInitialSketch: true
    });

    expect(document.getElementById('initial-loading-sketch')).toBeTruthy();

    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();

    vi.advanceTimersByTime(650);
    expect(document.getElementById('initial-loading-sketch')).toBeTruthy();

    // Another activation during the handoff must not restart the original timer.
    await router.navigateByUrl('/other');
    fixture.detectChanges();
    await fixture.whenStable();
    vi.advanceTimersByTime(50);
    expect(document.getElementById('initial-loading-sketch')).toBeNull();
  });

  it('does not recreate the initial sketch on subsequent route activations', async () => {
    const { fixture, router } = await setup({
      cmsLoading: true,
      reducedMotion: false,
      perfNow: 1100,
      withInitialSketch: true
    });

    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.getElementById('initial-loading-sketch')).toBeNull();

    // Navigating again does not re-create or fail
    await router.navigateByUrl('/other');
    fixture.detectChanges();
    expect(document.getElementById('initial-loading-sketch')).toBeNull();
  });

  it('removes static initial-loading-sketch immediately when prefers-reduced-motion is active', async () => {
    await setup({
      cmsLoading: true,
      reducedMotion: true,
      perfNow: 50,
      withInitialSketch: true
    });

    expect(document.getElementById('initial-loading-sketch')).toBeNull();
  });

  it('leaves the static sketch untouched during server route activation', async () => {
    const { fixture, router } = await setup({
      platform: 'server',
      withInitialSketch: true,
      perfNow: 1100
    });

    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.getElementById('initial-loading-sketch')).toBeTruthy();
  });
});
