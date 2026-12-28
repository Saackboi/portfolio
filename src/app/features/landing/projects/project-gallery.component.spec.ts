import { afterEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ProjectCard } from '../../../core/models/portfolio-content.model';
import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { PortfolioContentService } from '../../../core/services/portfolio-content.service';
import { SectionNavigationService } from '../../../core/services/section-navigation.service';
import { PREVIEW_TIMEOUT_MS, ProjectGalleryComponent } from './project-gallery.component';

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
    subtitle: 'Arquitectura digital',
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

  function setup() {
    const loading = signal(true);
    const error = signal<string | null>(null);
    const projects = signal<ProjectCard[]>([]);
    const openProject = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    TestBed.configureTestingModule({
      imports: [ProjectGalleryComponent],
      providers: [
        { provide: PortfolioContentService, useValue: { loading, error, projects } },
        { provide: GsapAnimationService, useValue: { jellyTap: vi.fn() } },
        { provide: SectionNavigationService, useValue: {
          activeSection: signal('proyectos'),
          activeProjectSlug: signal(null),
          isContactOpen: signal(false),
          openProject
        } }
      ]
    });

    const fixture = TestBed.createComponent(ProjectGalleryComponent);
    fixture.detectChanges();

    return {
      fixture, error, loading, openProject,
      el: fixture.nativeElement as HTMLElement,
      setProjects(list = MOCK_PROJECTS) {
        projects.set(list);
        loading.set(false);
        fixture.detectChanges();
      }
    };
  }

  function decodedImage(image: HTMLImageElement, decode = Promise.resolve()): void {
    Object.defineProperty(image, 'naturalWidth', { value: 640 });
    Object.defineProperty(image, 'decode', { value: () => decode });
    image.dispatchEvent(new Event('load'));
  }

  it('withholds real cards until the catalog images have decoded', async () => {
    const { fixture, el, setProjects } = setup();
    expect(el.textContent).toContain('Sincronizando catálogo');

    const dataUri = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    setProjects([{ ...MOCK_PROJECTS[0], image: dataUri }, MOCK_PROJECTS[1]]);
    const [first, second] = el.querySelectorAll<HTMLImageElement>('img.projects__preload');
    expect(first.getAttribute('src')).toBe(dataUri);
    expect(first.getAttribute('fetchpriority')).toBe('high');
    expect(second.getAttribute('loading')).toBe('eager');

    let resolveDecode!: () => void;
    decodedImage(first, new Promise<void>(resolve => resolveDecode = resolve));
    decodedImage(second);
    await fixture.whenStable();

    expect(el.querySelector('.projects__stage--loading')).toBeTruthy();
    expect(el.querySelector('app-flex-carousel')).toBeNull();
    expect(el.querySelector('.polaroid-frame__cta')).toBeNull();

    resolveDecode();
    await Promise.resolve();
    await fixture.whenStable();
    expect(el.querySelector('.projects__stage--loading')).toBeNull();
    expect(el.querySelector('button[aria-label="Abrir ORIZON"] img')?.getAttribute('src')).toBe(dataUri);
    expect(el.querySelector('.projects__caption-title')?.textContent).toBe('ORIZON');
  });

  it('presents an explicit preview fallback for failed and missing images', async () => {
    const { fixture, el, setProjects } = setup();
    setProjects([MOCK_PROJECTS[0], { ...MOCK_PROJECTS[1], image: '' }]);

    el.querySelector('img.projects__preload')?.dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(el.querySelector('.projects__stage--loading')).toBeNull();
    expect(el.querySelector('button[aria-label="Abrir ORIZON"]')?.textContent).toContain('Vista previa no disponible');
    expect(el.querySelector('button[aria-label="Abrir ORIZON"]')).toBeTruthy();
  });

  it('resolves a stalled preview to a fallback after the timeout', () => {
    vi.useFakeTimers();
    const { fixture, el, setProjects } = setup();
    setProjects([MOCK_PROJECTS[0]]);

    vi.advanceTimersByTime(PREVIEW_TIMEOUT_MS - 1);
    fixture.detectChanges();
    expect(el.querySelector('app-flex-carousel')).toBeNull();

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(el.querySelector('.projects__stage--loading')).toBeNull();
    expect(el.querySelector('button[aria-label="Abrir ORIZON"]')?.textContent).toContain('Vista previa no disponible');
  });

  it('wraps selection, exposes captions and opens the current slug without WebGL', async () => {
    const { fixture, el, openProject, setProjects } = setup();
    setProjects(MOCK_PROJECTS.map(project => ({ ...project, image: '' })));
    await fixture.whenStable();

    const region = el.querySelector('.flex-carousel')!;
    region.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(el.querySelector('.projects__caption-title')?.textContent).toBe('KODEX');
    expect(el.querySelector('.projects__caption-text')?.textContent).toBe('Editor de arquitectura');
    expect(el.querySelector('.projects__caption-meta')?.textContent).toContain('PRJ-02 • 2025');

    region.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(openProject).toHaveBeenCalledExactlyOnceWith('kodex');
  });

  it('opens the lateral project on the first click without changing the centered caption', async () => {
    const { fixture, el, openProject, setProjects } = setup();
    setProjects(MOCK_PROJECTS.map(project => ({ ...project, image: '' })));
    await fixture.whenStable();

    expect(el.querySelector('.projects__caption-title')?.textContent).toBe('ORIZON');
    expect(el.querySelector('.projects__caption button')).toBeNull();
    el.querySelector<HTMLButtonElement>('button[aria-label="Abrir KODEX"]')?.click();

    expect(openProject).toHaveBeenCalledExactlyOnceWith('kodex');
    expect(el.querySelector('.projects__caption-title')?.textContent).toBe('ORIZON');
  });

  it('renders error and empty states when the catalog returns no projects', async () => {
    const { fixture, el, error, loading } = setup();
    error.set('No se pudo conectar con el catálogo de proyectos.');
    loading.set(false);
    await fixture.whenStable();

    expect(el.textContent).toContain('Catálogo no disponible');
    expect(el.textContent).toContain('No se pudo conectar con el catálogo de proyectos.');

    error.set(null);
    await fixture.whenStable();
    expect(el.textContent).toContain('Sin proyectos');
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
