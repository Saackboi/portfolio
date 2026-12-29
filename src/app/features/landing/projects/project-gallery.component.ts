import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef, HostListener, PLATFORM_ID,
  computed, effect, inject, input, signal, viewChild
} from '@angular/core';

import { ProjectCard } from '../../../core/models/portfolio-content.model';
import { projectPath } from '../../../core/models/project-route';
import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { PortfolioContentService } from '../../../core/services/portfolio-content.service';
import { SectionNavigationService } from '../../../core/services/section-navigation.service';
import { FlexCarouselComponent } from './flex-carousel.component';

export const PREVIEW_TIMEOUT_MS = 8000;

@Component({
  selector: 'app-project-gallery',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FlexCarouselComponent],
  templateUrl: './project-gallery.component.html',
  styleUrl: './project-gallery.component.css'
})
export class ProjectGalleryComponent {
  readonly staticView = input(false);

  private readonly portfolioContent = inject(PortfolioContentService);
  private readonly sectionNav = inject(SectionNavigationService);
  private readonly animation = inject(GsapAnimationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly carousel = viewChild(FlexCarouselComponent);
  private readonly previews = signal<ReadonlyMap<ProjectCard, HTMLImageElement | null>>(new Map());

  protected readonly indexableProjectSlugs = this.portfolioContent.indexableProjectSlugs;
  protected readonly projectPath = projectPath;
  protected readonly projects = this.portfolioContent.projects;
  protected readonly isLoading = this.portfolioContent.loading;
  protected readonly loadError = this.portfolioContent.error;
  protected readonly selectedIndex = signal(0);
  protected readonly carouselOptions = { captureWheel: false, cardHeight: 0.64 };
  protected readonly modalOpen = computed(() => !!this.sectionNav.activeProjectSlug() || this.sectionNav.isContactOpen());
  protected readonly pending = computed(() => this.projects().filter(project => project.image && !this.previews().has(project)));
  protected readonly ready = computed(() => !this.isLoading() && this.projects().length > 0 && this.pending().length === 0);
  protected readonly items = computed(() => this.ready()
    ? this.projects().map(project => ({ image: this.previews().get(project) ?? null, title: project.title }))
    : []
  );
  protected readonly activeProject = computed(() => this.projects()[this.selectedIndex()] ?? this.projects()[0]);
  protected readonly total = computed(() => String(this.projects().length).padStart(2, '0'));
  protected readonly position = computed(() => String(this.selectedIndex() + 1).padStart(2, '0'));

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    effect(onCleanup => {
      if (this.staticView() || this.isLoading() || this.loadError()) return;
      const projects = this.projects();
      const timeout = setTimeout(() => {
        this.previews.update(current => {
          const missing = projects.filter(project => project.image && !current.has(project));
          if (!missing.length) return current;
          const settled = new Map(current);
          missing.forEach(project => settled.set(project, null));
          return settled;
        });
      }, PREVIEW_TIMEOUT_MS);
      onCleanup(() => clearTimeout(timeout));
    });
  }

  protected async loadPreview(project: ProjectCard, event: Event): Promise<void> {
    const image = event.target as HTMLImageElement;
    try {
      await image.decode?.();
      this.finishPreview(project, image.naturalWidth > 0 ? image : null);
    } catch {
      this.finishPreview(project, null);
    }
  }

  protected finishPreview(project: ProjectCard, image: HTMLImageElement | null): void {
    if (this.destroyRef.destroyed || !this.projects().includes(project)) return;
    this.previews.update(previous => {
      if (previous.has(project)) return previous;
      const next = new Map(previous);
      next.set(project, image);
      return next;
    });
  }

  protected move(delta: number, event?: MouseEvent): void {
    if (this.modalOpen()) return;
    if (event?.currentTarget instanceof HTMLElement) this.animation.jellyTap(event.currentTarget);
    this.carousel()?.move(delta);
  }

  protected openProject(index: number): void {
    const slug = this.projects()[index]?.slug;
    if (slug && this.ready() && !this.modalOpen()) this.sectionNav.openProject(slug);
  }

  @HostListener('window:keydown', ['$event'])
  protected globalArrow(event: KeyboardEvent): void {
    if (event.defaultPrevented || this.sectionNav.activeSection() !== 'proyectos' || this.modalOpen()) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (!this.ready() || this.projects().length < 2) return;
    event.preventDefault();
    this.move(event.key === 'ArrowLeft' ? -1 : 1);
  }
}
