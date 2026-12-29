import { afterEach, describe, it, expect, vi } from 'vitest';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ProjectCard } from '../../../core/models/portfolio-content.model';
import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { PortfolioContentService } from '../../../core/services/portfolio-content.service';
import { SectionNavigationService } from '../../../core/services/section-navigation.service';
import {
  FIRST_CARD_READY_TIMEOUT_MS,
  ProjectGalleryComponent
} from './project-gallery.component';

const MOCK_PROJECTS: ProjectCard[] = [
  {
    title: 'ORIZON',
    description: 'Plataforma colaborativa en la nube',
    year: '2026',
    code: 'PRJ-01',
    image: '/assets/projects/orizon.webp',
    tapeTone: 'yellow',
    tilt: 'neutral',
    slug: 'orizon'
  },
  {
    title: 'KODEX',
    description: 'Editor de arquitectura',
    year: '2025',
    code: 'PRJ-02',
    image: '/assets/projects/kodex.webp',
    tapeTone: 'blue',
    tilt: 'right',
    slug: 'kodex'
  }
];

describe('ProjectGalleryComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setup(options?: { reducedMotion?: boolean }) {
    const loadingSignal = signal(true);
    const errorSignal = signal<string | null>(null);
    const projectsSignal = signal<ProjectCard[]>([]);

    const mockPortfolioContent = {
      loading: loadingSignal.asReadonly(),
      error: errorSignal.asReadonly(),
      projects: projectsSignal.asReadonly(),
      indexableProjectSlugs: computed(() => new Set(projectsSignal().map(project => project.slug)))
    };

    const mockGsapAnimation = {
      isReducedMotion: vi.fn(() => options?.reducedMotion ?? false),
      deskEntrance: vi.fn(),
      jellyTap: vi.fn(),
      carouselSlide: vi.fn(),
      projectZoom: vi.fn()
    };

    const mockSectionNav = {
      activeSection: signal<'inicio' | 'sobre-mi' | 'proyectos'>('proyectos').asReadonly(),
      activeProjectSlug: signal<string | null>(null).asReadonly(),
      isContactOpen: signal(false).asReadonly(),
      openProject: vi.fn()
    };

    TestBed.configureTestingModule({
      imports: [ProjectGalleryComponent],
      providers: [
        provideRouter([]),
        { provide: PortfolioContentService, useValue: mockPortfolioContent },
        { provide: GsapAnimationService, useValue: mockGsapAnimation },
        { provide: SectionNavigationService, useValue: mockSectionNav }
      ]
    });

    const fixture = TestBed.createComponent(ProjectGalleryComponent);
    fixture.detectChanges();

    return {
      fixture,
      loadingSignal,
      errorSignal,
      projectsSignal,
      mockGsapAnimation
    };
  }

  it('keeps skeleton visible through Firebase load and first image load, then reveals without user interaction', async () => {
    const { fixture, loadingSignal, projectsSignal, mockGsapAnimation } = setup();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.projects__stage--loading')).toBeTruthy();
    expect(el.textContent).toContain('Cargando proyectos...');
    expect(el.querySelectorAll('article.polaroid-frame').length).toBe(0);
    expect(mockGsapAnimation.deskEntrance).not.toHaveBeenCalled();

    // Simulate async Firestore completion outside any click/tap handler.
    await Promise.resolve().then(() => {
      projectsSignal.set(MOCK_PROJECTS);
      loadingSignal.set(false);
    });

    await fixture.whenStable();

    // Skeleton must remain visible while the first active card image is still loading.
    expect(el.querySelector('.projects__stage--loading')).toBeTruthy();
    expect(el.textContent).toContain('Preparando la primera tarjeta...');
    expect(el.querySelector('.projects__real-layer--preparing')).toBeTruthy();
    expect(mockGsapAnimation.deskEntrance).not.toHaveBeenCalled();

    const images = el.querySelectorAll('img.polaroid-frame__photo');
    expect(images.length).toBe(2);
    expect(images[0].getAttribute('loading')).toBe('eager');
    expect(images[0].getAttribute('fetchpriority')).toBe('high');
    expect(images[1].getAttribute('loading')).toBe('eager');

    // First active image finishes loading without user interaction.
    images[0].dispatchEvent(new Event('load'));
    await fixture.whenStable();

    expect(el.querySelector('.projects__stage--loading')).toBeNull();
    expect(el.querySelector('.projects__real-layer--preparing')).toBeNull();

    const cards = el.querySelectorAll('article.polaroid-frame');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('ORIZON');
    expect(mockGsapAnimation.deskEntrance).toHaveBeenCalledTimes(1);
  });

  it('renders data URI project images without NG02952 on async load transition without user interaction', async () => {
    const { fixture, loadingSignal, projectsSignal } = setup();
    const el = fixture.nativeElement as HTMLElement;
    const dataUri = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

    await Promise.resolve().then(() => {
      projectsSignal.set([
        { ...MOCK_PROJECTS[0], image: dataUri },
        MOCK_PROJECTS[1]
      ]);
      loadingSignal.set(false);
    });

    await fixture.whenStable();

    expect(el.querySelector('.projects__stage--loading')).toBeTruthy();

    const images = el.querySelectorAll('img.polaroid-frame__photo');
    expect(images.length).toBe(2);
    expect(images[0].getAttribute('src')).toBe(dataUri);
    expect(images[0].getAttribute('loading')).toBe('eager');
    expect(images[0].getAttribute('fetchpriority')).toBe('high');
    expect(images[1].getAttribute('src')).toBe('/assets/projects/kodex.webp');

    images[0].dispatchEvent(new Event('load'));
    await fixture.whenStable();

    expect(el.querySelector('.projects__stage--loading')).toBeNull();

    const cards = el.querySelectorAll('article.polaroid-frame');
    expect(cards.length).toBe(2);
    expect(cards[0].classList.contains('polaroid-frame--active')).toBe(true);
    expect(cards[0].textContent).toContain('ORIZON');
    expect(cards[1].classList.contains('polaroid-frame--right')).toBe(true);
    expect(cards[1].textContent).toContain('KODEX');
  });

  it('dismisses skeleton and shows fallback when the first card image fails to load', async () => {
    const { fixture, loadingSignal, projectsSignal, mockGsapAnimation } = setup();
    const el = fixture.nativeElement as HTMLElement;

    projectsSignal.set(MOCK_PROJECTS);
    loadingSignal.set(false);
    await fixture.whenStable();

    expect(el.querySelector('.projects__stage--loading')).toBeTruthy();

    const firstImg = el.querySelector('.polaroid-frame--active img.polaroid-frame__photo') as HTMLImageElement;
    firstImg.dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(el.querySelector('.projects__stage--loading')).toBeNull();
    expect(el.querySelector('.polaroid-frame--active .polaroid-frame__photo-fallback')).toBeTruthy();
    expect(el.textContent).toContain('Vista previa no disponible');
    expect(mockGsapAnimation.deskEntrance).toHaveBeenCalledTimes(1);
  });

  it('dismisses skeleton after timeout so a stalled image cannot cause an infinite skeleton', async () => {
    vi.useFakeTimers();
    const { fixture, loadingSignal, projectsSignal } = setup();
    const el = fixture.nativeElement as HTMLElement;

    projectsSignal.set(MOCK_PROJECTS);
    loadingSignal.set(false);
    fixture.detectChanges();

    expect(el.querySelector('.projects__stage--loading')).toBeTruthy();

    vi.advanceTimersByTime(FIRST_CARD_READY_TIMEOUT_MS - 1);
    fixture.detectChanges();
    expect(el.querySelector('.projects__stage--loading')).toBeTruthy();

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(el.querySelector('.projects__stage--loading')).toBeNull();
    expect(el.querySelector('.polaroid-frame--active .polaroid-frame__photo-fallback')).toBeTruthy();
  });

  it('skips GSAP deskEntrance when prefers-reduced-motion is active', async () => {
    const { fixture, loadingSignal, projectsSignal, mockGsapAnimation } = setup({
      reducedMotion: true
    });
    const el = fixture.nativeElement as HTMLElement;

    projectsSignal.set(MOCK_PROJECTS);
    loadingSignal.set(false);
    await fixture.whenStable();

    const firstImg = el.querySelector('.polaroid-frame--active img.polaroid-frame__photo') as HTMLImageElement;
    firstImg.dispatchEvent(new Event('load'));
    await fixture.whenStable();

    expect(el.querySelector('.projects__stage--loading')).toBeNull();
    expect(el.querySelector('.projects__real-layer--preparing')).toBeNull();
    expect(mockGsapAnimation.deskEntrance).not.toHaveBeenCalled();
  });

  it('renders error and empty fallbacks when loading finishes without projects', async () => {
    const { fixture, loadingSignal, errorSignal } = setup();
    const el = fixture.nativeElement as HTMLElement;

    errorSignal.set('No se pudo conectar con el catálogo de proyectos.');
    loadingSignal.set(false);
    await fixture.whenStable();

    expect(el.textContent).toContain('Catálogo no disponible');
    expect(el.textContent).toContain('No se pudo conectar con el catálogo de proyectos.');

    errorSignal.set(null);
    await fixture.whenStable();

    expect(el.textContent).toContain('Sin proyectos');
    expect(el.textContent).toContain('No hay proyectos disponibles para mostrar.');
  });

  it('renders semantic project content visible without aria-hidden or loading skeleton when isActive is false (SSR/no-JS)', async () => {
    const { fixture, loadingSignal, projectsSignal, mockGsapAnimation } = setup();
    fixture.componentRef.setInput('isActive', false);
    projectsSignal.set(MOCK_PROJECTS);
    loadingSignal.set(false);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const realLayer = el.querySelector('.projects__real-layer');
    expect(realLayer).toBeTruthy();
    expect(realLayer?.getAttribute('aria-hidden')).toBeNull();
    expect(realLayer?.classList.contains('projects__real-layer--preparing')).toBe(false);
    expect(el.querySelector('.projects__loading-layer')).toBeNull();

    const images = el.querySelectorAll('img.polaroid-frame__photo');
    expect(images.length).toBe(2);
    expect(images[0].getAttribute('loading')).toBe('lazy');
    expect(Array.from(el.querySelectorAll('a.polaroid-frame__cta'), link => link.getAttribute('href')))
      .toEqual(['/projects/orizon/', '/projects/kodex/']);
    expect(el.textContent).toContain('ORIZON');
    expect(el.textContent).toContain('KODEX');
    expect(mockGsapAnimation.deskEntrance).not.toHaveBeenCalled();
  });

  it('renders deterministic empty fallback without skeleton when hydrated from empty TransferState', async () => {
    const { fixture, loadingSignal, projectsSignal } = setup();
    fixture.componentRef.setInput('isActive', false);
    projectsSignal.set([]);
    loadingSignal.set(false);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.projects__loading-layer')).toBeNull();
    expect(el.querySelector('.projects__status')).toBeTruthy();
    expect(el.textContent).toContain('Sin proyectos');
  });
});
