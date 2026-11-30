import { describe, it, expect, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ProjectCard } from '../../../core/models/portfolio-content.model';
import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { PortfolioContentService } from '../../../core/services/portfolio-content.service';
import { SectionNavigationService } from '../../../core/services/section-navigation.service';
import { ProjectGalleryComponent } from './project-gallery.component';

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
  function setup() {
    const loadingSignal = signal(true);
    const errorSignal = signal<string | null>(null);
    const projectsSignal = signal<ProjectCard[]>([]);

    const mockPortfolioContent = {
      loading: loadingSignal.asReadonly(),
      error: errorSignal.asReadonly(),
      projects: projectsSignal.asReadonly()
    };

    const mockGsapAnimation = {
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
      projectsSignal
    };
  }

  it('shows loading placeholders first and transitions to eager project cards without user interaction', async () => {
    const { fixture, loadingSignal, projectsSignal } = setup();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.projects__stage--loading')).toBeTruthy();
    expect(el.textContent).toContain('Cargando proyectos...');
    expect(el.querySelectorAll('article.polaroid-frame').length).toBe(0);

    // Simulate async Firestore completion outside any click/tap handler.
    await Promise.resolve().then(() => {
      projectsSignal.set(MOCK_PROJECTS);
      loadingSignal.set(false);
    });

    await fixture.whenStable();

    expect(el.querySelector('.projects__stage--loading')).toBeNull();

    const cards = el.querySelectorAll('article.polaroid-frame');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('ORIZON');

    const images = el.querySelectorAll('img.polaroid-frame__photo');
    expect(images.length).toBe(2);
    expect(images[0].getAttribute('loading')).toBe('eager');
    expect(images[0].getAttribute('fetchpriority')).toBe('high');
    expect(images[1].getAttribute('loading')).toBe('eager');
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

    expect(el.querySelector('.projects__stage--loading')).toBeNull();

    const cards = el.querySelectorAll('article.polaroid-frame');
    expect(cards.length).toBe(2);
    expect(cards[0].classList.contains('polaroid-frame--active')).toBe(true);
    expect(cards[0].textContent).toContain('ORIZON');
    expect(cards[1].classList.contains('polaroid-frame--right')).toBe(true);
    expect(cards[1].textContent).toContain('KODEX');

    const images = el.querySelectorAll('img.polaroid-frame__photo');
    expect(images.length).toBe(2);
    expect(images[0].getAttribute('src')).toBe(dataUri);
    expect(images[0].getAttribute('loading')).toBe('eager');
    expect(images[0].getAttribute('fetchpriority')).toBe('high');
    expect(images[1].getAttribute('src')).toBe('/assets/projects/kodex.webp');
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
});
