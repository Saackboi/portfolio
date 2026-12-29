import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal
} from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import gsap from 'gsap';

import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { PortfolioContentService } from '../../../core/services/portfolio-content.service';
import { SectionNavigationService } from '../../../core/services/section-navigation.service';
import { ProjectCard } from '../../../core/models/portfolio-content.model';
import { projectPath } from '../../../core/models/project-route';

export const FIRST_CARD_READY_TIMEOUT_MS = 8000;

@Component({
  selector: 'app-project-gallery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage],
  templateUrl: './project-gallery.component.html',
  styleUrl: './project-gallery.component.css'
})
export class ProjectGalleryComponent {
  readonly isActive = input<boolean>(true);

  private readonly portfolioContent = inject(PortfolioContentService);
  private readonly sectionNav = inject(SectionNavigationService);
  private readonly gsapAnimation = inject(GsapAnimationService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  private readyTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private hasPlayedEntrance = false;
  private wasProjectModalOpen = false;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearReadyTimeout());

    // Keep skeleton visible while Firebase loads and while the first active card/image prepares.
    effect(() => {
      const preparing = this.isActive() && this.showRealStage() && !this.isFirstCardReady();
      if (!preparing) {
        this.clearReadyTimeout();
        return;
      }

      const active = this.activeProject();
      if (!active?.image) {
        this.markFirstCardReady();
        return;
      }

      this.scheduleReadyTimeout();

      afterNextRender(
        () => {
          if (this.isFirstCardReady() || !this.showRealStage()) {
            return;
          }
          const activeImg = this.host.nativeElement.querySelector(
            '.projects__stage:not(.projects__stage--loading) .polaroid-frame--active img.polaroid-frame__photo'
          ) as HTMLImageElement | null;
          if (activeImg && activeImg.complete && activeImg.naturalWidth > 0) {
            this.resolveImageElementReady(activeImg);
          }
        },
        { injector: this.injector }
      );
    });

    // Run GSAP entrance only after real cards exist and the first card is ready.
    effect(() => {
      if (!this.isActive() || !this.isStageReady() || this.hasPlayedEntrance) {
        return;
      }
      this.hasPlayedEntrance = true;

      if (this.isReducedMotion()) {
        return;
      }

      afterNextRender(
        () => {
          if (!this.isStageReady()) {
            return;
          }
          this.gsapAnimation.deskEntrance(this.host.nativeElement);
        },
        { injector: this.injector }
      );
    });

    // Reset card inline styles only when closing an opened project modal.
    effect(() => {
      const activeSlug = this.sectionNav.activeProjectSlug();
      if (activeSlug) {
        this.wasProjectModalOpen = true;
        return;
      }

      if (!this.wasProjectModalOpen) {
        return;
      }
      this.wasProjectModalOpen = false;

      const cards = this.host.nativeElement.querySelectorAll(
        '.polaroid-frame:not(.polaroid-frame--skeleton)'
      );
      const blackout = this.host.nativeElement.querySelector('.projects__blackout') as HTMLElement | null;
      const viewport = this.host.nativeElement.querySelector('.projects__viewport') as HTMLElement | null;

      cards.forEach((c: Element) => {
        if (c instanceof HTMLElement) {
          c.style.transition = 'none';
          gsap.set(c, { clearProps: 'all' });
          void c.offsetHeight;
          c.style.transition = '';
        }
      });

      if (blackout) {
        gsap.set(blackout, { clearProps: 'all', opacity: 0 });
      }
      if (viewport) {
        viewport.style.overflow = 'hidden';
      }
    });
  }

  protected readonly projects = this.portfolioContent.projects;
  protected readonly indexableProjectSlugs = this.portfolioContent.indexableProjectSlugs;
  protected readonly projectPath = projectPath;
  protected readonly isLoading = this.portfolioContent.loading;
  protected readonly loadError = this.portfolioContent.error;
  protected readonly selectedIndex = signal<number>(0);
  protected readonly isOpening = signal<boolean>(false);
  protected readonly openingSlug = signal<string>('');
  protected readonly isBlackoutActive = signal<boolean>(false);
  protected readonly isFirstCardReady = signal<boolean>(false);
  private readonly loadedImageIndices = signal<ReadonlySet<number>>(new Set());
  private readonly failedImageIndices = signal<ReadonlySet<number>>(new Set());
  private readonly timedOutIndices = signal<ReadonlySet<number>>(new Set());

  protected readonly showRealStage = computed(
    () => !this.isLoading() && !this.loadError() && this.projects().length > 0
  );
  protected readonly isStageReady = computed(
    () => this.showRealStage() && this.isFirstCardReady()
  );
  protected readonly isPreparingStage = computed(
    () => this.isActive() && this.showRealStage() && !this.isFirstCardReady()
  );
  protected readonly showSkeleton = computed(
    () => this.isLoading() || this.isPreparingStage()
  );

  private touchStartX = 0;
  private touchStartY = 0;

  protected readonly totalCount = computed(() => this.projects().length);
  protected readonly formattedIndex = computed(() => String(this.selectedIndex() + 1).padStart(2, '0'));
  protected readonly formattedTotal = computed(() => String(this.totalCount()).padStart(2, '0'));
  protected readonly progressPercent = computed(() => this.totalCount() ? Math.round(((this.selectedIndex() + 1) / this.totalCount()) * 100) : 0);

  protected readonly activeProject = computed<ProjectCard | undefined>(() => {
    const list = this.projects();
    if (!list.length) return undefined;
    const idx = Math.max(0, Math.min(this.selectedIndex(), list.length - 1));
    return list[idx];
  });

  protected readonly prevProject = computed<ProjectCard | undefined>(() => {
    const list = this.projects();
    if (list.length <= 1) return undefined;
    const idx = (this.selectedIndex() - 1 + list.length) % list.length;
    return list[idx];
  });

  protected readonly nextProject = computed<ProjectCard | undefined>(() => {
    const list = this.projects();
    if (list.length <= 1) return undefined;
    const idx = (this.selectedIndex() + 1) % list.length;
    return list[idx];
  });

  selectProject(index: number, direction: number = 1, event?: MouseEvent): void {
    const total = this.totalCount();
    if (!this.isStageReady() || total === 0) return;

    if (event?.currentTarget instanceof HTMLElement) {
      this.gsapAnimation.jellyTap(event.currentTarget);
    }

    const newIndex = (index + total) % total;
    this.selectedIndex.set(newIndex);

    setTimeout(() => {
      const track = this.host.nativeElement.querySelector(
        '.projects__stage:not(.projects__stage--loading) .projects__track'
      ) as HTMLElement | null;
      if (track) {
        this.gsapAnimation.carouselSlide(track, direction);
      }
    }, 10);
  }

  openProject(slug: string | undefined, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.isStageReady() || this.isOpening() || !slug) return;

    this.isOpening.set(true);
    this.openingSlug.set(slug);

    const activeCard = this.host.nativeElement.querySelector(
      '.projects__stage:not(.projects__stage--loading) .polaroid-frame--active'
    ) as HTMLElement | null;
    const blackout = this.host.nativeElement.querySelector('.projects__blackout') as HTMLElement | null;
    const viewport = this.host.nativeElement.querySelector('.projects__viewport') as HTMLElement | null;

    if (activeCard && blackout) {
      this.gsapAnimation.projectZoom(activeCard, blackout, viewport, () => {
        this.sectionNav.openProject(slug);
        this.isOpening.set(false);
        this.openingSlug.set('');

        // Clean up card instantly while covered by the modal so closing the modal has zero glitches
        setTimeout(() => {
          activeCard.style.transition = 'none';
          gsap.set(activeCard, { clearProps: 'all' });
          void activeCard.offsetHeight; // Force reflow
          activeCard.style.transition = '';

          gsap.set(blackout, { clearProps: 'all', opacity: 0 });
          if (viewport) {
            viewport.style.overflow = 'hidden';
          }
        }, 200);
      });
    } else {
      this.sectionNav.openProject(slug);
      this.isOpening.set(false);
      this.openingSlug.set('');
    }
  }

  next(event?: MouseEvent): void {
    this.selectProject(this.selectedIndex() + 1, 1, event);
  }

  prev(event?: MouseEvent): void {
    this.selectProject(this.selectedIndex() - 1, -1, event);
  }

  @HostListener('window:keydown.ArrowLeft')
  handleArrowLeft(): void {
    if (this.sectionNav.activeSection() === 'proyectos' && !this.sectionNav.isContactOpen()) {
      this.prev();
    }
  }

  @HostListener('window:keydown.ArrowRight')
  handleArrowRight(): void {
    if (this.sectionNav.activeSection() === 'proyectos' && !this.sectionNav.isContactOpen()) {
      this.next();
    }
  }

  @HostListener('touchstart', ['$event'])
  handleTouchStart(event: TouchEvent): void {
    if (event.touches.length > 0) {
      this.touchStartX = event.touches[0].clientX;
      this.touchStartY = event.touches[0].clientY;
    }
  }

  @HostListener('touchend', ['$event'])
  handleTouchEnd(event: TouchEvent): void {
    if (event.changedTouches.length > 0) {
      const deltaX = event.changedTouches[0].clientX - this.touchStartX;
      const deltaY = event.changedTouches[0].clientY - this.touchStartY;

      // Ensure horizontal swipe is dominant over vertical scroll
      if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY)) {
        if (deltaX < 0) {
          this.next();
        } else {
          this.prev();
        }
      }
    }
  }

  protected tapeClass(tone?: string): string {
    return `polaroid-frame__tape--${tone ?? 'yellow'}`;
  }

  protected isDataUri(src?: string): boolean {
    return !!src && src.startsWith('data:');
  }

  protected hasImageFallback(index: number): boolean {
    if (this.failedImageIndices().has(index)) {
      return true;
    }
    return this.timedOutIndices().has(index) && !this.loadedImageIndices().has(index);
  }

  protected onProjectImageLoad(index: number, event: Event): void {
    this.loadedImageIndices.update(prev => {
      if (prev.has(index)) return prev;
      const next = new Set(prev);
      next.add(index);
      return next;
    });

    if (index !== this.selectedIndex() || this.isFirstCardReady()) {
      return;
    }

    const img = event.target as HTMLImageElement | null;
    this.resolveImageElementReady(img);
  }

  protected onProjectImageError(index: number): void {
    this.failedImageIndices.update(prev => {
      if (prev.has(index)) return prev;
      const next = new Set(prev);
      next.add(index);
      return next;
    });

    if (index === this.selectedIndex()) {
      this.markFirstCardReady();
    }
  }

  private resolveImageElementReady(img: HTMLImageElement | null): void {
    if (img && typeof img.decode === 'function') {
      img
        .decode()
        .catch(() => undefined)
        .finally(() => {
          this.markFirstCardReady();
        });
      return;
    }
    this.markFirstCardReady();
  }

  private scheduleReadyTimeout(): void {
    if (this.readyTimeoutId !== null || this.isFirstCardReady()) {
      return;
    }

    this.readyTimeoutId = setTimeout(() => {
      this.readyTimeoutId = null;
      if (this.isFirstCardReady()) {
        return;
      }

      const activeIdx = this.selectedIndex();
      this.timedOutIndices.update(prev => {
        if (prev.has(activeIdx)) return prev;
        const next = new Set(prev);
        next.add(activeIdx);
        return next;
      });
      this.markFirstCardReady();
    }, FIRST_CARD_READY_TIMEOUT_MS);
  }

  private clearReadyTimeout(): void {
    if (this.readyTimeoutId !== null) {
      clearTimeout(this.readyTimeoutId);
      this.readyTimeoutId = null;
    }
  }

  private markFirstCardReady(): void {
    this.clearReadyTimeout();
    if (!this.isFirstCardReady()) {
      this.isFirstCardReady.set(true);
    }
  }

  private isReducedMotion(): boolean {
    if (this.gsapAnimation.isReducedMotion?.()) {
      return true;
    }
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
