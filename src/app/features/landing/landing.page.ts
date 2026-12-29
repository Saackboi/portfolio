import {
  AnimationCallbackEvent,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  OnInit,
  PLATFORM_ID,
  afterNextRender,
  effect,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import gsap from 'gsap';

import { keepDialogFocus } from '../../core/animations/dialog-focus';
import { GsapAnimationService } from '../../core/services/gsap-animation.service';
import { PortfolioContentService } from '../../core/services/portfolio-content.service';
import { SectionNavigationService } from '../../core/services/section-navigation.service';
import { SeoService } from '../../core/services/seo.service';

import { AboutSectionComponent } from './about/about-section.component';
import { ContactSectionComponent } from './contact/contact-section.component';
import { HeroComponent } from './hero/hero.component';
import { LandingBackgroundsService } from './landing-backgrounds.service';
import { ProjectGalleryComponent } from './projects/project-gallery.component';
import { ProjectDetailModalComponent } from './projects/project-detail-modal/project-detail-modal.component';

@Component({
  selector: 'app-landing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HeroComponent,
    AboutSectionComponent,
    ProjectGalleryComponent,
    ContactSectionComponent,
    ProjectDetailModalComponent
  ],
  templateUrl: './landing.page.html',
  styleUrls: ['./contact-control.css', './landing.page.css']
})
export class LandingPage implements OnInit {
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sectionNav = inject(SectionNavigationService);
  private readonly gsapAnimation = inject(GsapAnimationService);
  private readonly portfolioContent = inject(PortfolioContentService);
  private readonly backgrounds = inject(LandingBackgroundsService);

  protected readonly interactive = signal(false);
  protected readonly activeSection = this.sectionNav.activeSection;
  protected readonly isContactOpen = this.sectionNav.isContactOpen;
  protected readonly activeProjectSlug = this.sectionNav.activeProjectSlug;
  protected readonly projects = this.portfolioContent.projects;
  protected readonly techStack = this.portfolioContent.techStack;

  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly contactOverlay = viewChild<ElementRef<HTMLElement>>('contactOverlay');
  private readonly contactDialog = viewChild<ElementRef<HTMLElement>>('contactDialog');
  private contactTrigger?: HTMLElement;
  private mountedContact?: HTMLElement;
  protected contactClosing = false;
  private readonly sectionEntries = new Map<HTMLElement, (restore: boolean) => void>();
  private finishSectionExit?: () => void;

  constructor() {
    const destroy = this.destroyRef;
    destroy.onDestroy(() => {
      this.finishSectionExit?.();
      this.sectionEntries.forEach((finish) => finish(true));
      if (this.mountedContact) this.gsapAnimation.stop(this.mountedContact);
    });
    afterNextRender(() => {
      let animateFragment = false;
      this.route.fragment.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(fragment => {
        this.sectionNav.syncFromFragment(fragment ?? 'inicio', animateFragment);
        animateFragment = true;
      });
      this.interactive.set(true);
      this.backgrounds.warm();
      const preference = this.host.nativeElement.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
      const finishMotion = () => {
        if (preference?.matches) {
          this.finishSectionExit?.();
          this.sectionEntries.forEach((finish) => finish(true));
        }
      };
      preference?.addEventListener('change', finishMotion);
      destroy.onDestroy(() => preference?.removeEventListener('change', finishMotion));
    });
    effect(() => {
      const overlay = this.contactOverlay()?.nativeElement;
      const dialog = this.contactDialog()?.nativeElement;
      if (overlay && dialog) {
        afterNextRender(() => {
          if (this.contactOverlay()?.nativeElement !== overlay || this.contactClosing) return;
          this.mountedContact = overlay;
          this.gsapAnimation.modalOpen(overlay, dialog, 'contact');
          dialog.querySelector<HTMLElement>('.contact-overlay__close')?.focus({ preventScroll: true });
        }, { injector: this.injector });
      } else if (this.mountedContact) {
        this.gsapAnimation.stop(this.mountedContact);
        this.mountedContact = undefined;
        this.contactClosing = false;
      }
    });
  }

  protected enterSection(event: AnimationCallbackEvent): void {
    const direction = this.sectionNav.transitionDirection();
    if (!isPlatformBrowser(this.platformId) || !direction || this.gsapAnimation.isReducedMotion()) {
      event.animationComplete();
      return;
    }

    const element = event.target as HTMLElement;
    this.sectionEntries.get(element)?.(true);
    let tween: gsap.core.Tween | undefined;
    const finish = (restore: boolean) => {
      tween?.kill();
      if (restore) {
        element.style.removeProperty('transform');
        element.style.removeProperty('opacity');
      }
      this.sectionEntries.delete(element);
      event.animationComplete();
    };
    this.sectionEntries.set(element, finish);
    try {
      tween = gsap.fromTo(element, { x: direction * 18, opacity: 0.86 }, {
        x: 0,
        opacity: 1,
        duration: 0.22,
        ease: 'power2.out',
        onComplete: () => finish(true)
      });
    } catch {
      finish(true);
    }
  }

  protected leaveSection(event: AnimationCallbackEvent): void {
    if (!isPlatformBrowser(this.platformId)) {
      event.animationComplete();
      return;
    }

    const element = event.target as HTMLElement;
    const direction = this.sectionNav.transitionDirection();
    const document = element.ownerDocument;
    const heldFocus = element.contains(document.activeElement);

    this.finishSectionExit?.();
    this.sectionEntries.get(element)?.(false);
    element.classList.add('screen-view--leaving');
    element.inert = true;
    element.setAttribute('aria-hidden', 'true');

    if (heldFocus) {
      afterNextRender(() => {
        if (this.isContactOpen() || this.activeProjectSlug() ||
            (document.activeElement !== document.body && !element.contains(document.activeElement))) return;

        const heading = this.host.nativeElement.querySelector<HTMLElement>(
          '.screen-view:not(.screen-view--leaving) h1, .screen-view:not(.screen-view--leaving) h2'
        );
        if (!heading) return;
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }, { injector: this.injector });
    }

    if (!direction || this.gsapAnimation.isReducedMotion()) {
      element.hidden = true;
      event.animationComplete();
      return;
    }

    let tween: gsap.core.Tween | undefined;
    const finish = () => {
      tween?.kill();
      element.hidden = true;
      this.finishSectionExit = undefined;
      event.animationComplete();
    };
    this.finishSectionExit = finish;
    try {
      tween = gsap.to(element, {
        x: -direction * 14,
        opacity: 0,
        duration: 0.15,
        ease: 'power1.in',
        onComplete: finish
      });
    } catch {
      finish();
    }
  }

  ngOnInit(): void {
    const title = 'Kevin Sánchez — Desarrollador Full-Stack | .NET & Angular';
    const description =
      'Desarrollador Full-Stack especializado en .NET y Angular. Construyo sistemas completos y escalables de inicio a fin, combinando arquitectura sólida, automatización y buenas prácticas de infraestructura.';
    const url = 'https://kojidev.me/';
    const image = 'https://kojidev.me/og-image.jpg';

    this.seo.setTitle(title);
    this.seo.setDescription(description);
    this.seo.setOpenGraph({ title, description, image, url });
    this.seo.setCanonical(url);
  }

  @HostListener('window:keydown.escape')
  handleEscape(): void {
    if (this.isContactOpen()) {
      this.closeContact();
    }
  }

  openContact(event?: MouseEvent): void {
    if (event?.currentTarget instanceof HTMLElement) {
      this.contactTrigger = event.currentTarget;
      this.gsapAnimation.jellyTap(event.currentTarget);
    }
    this.sectionNav.openContact();
  }

  closeContact(): void {
    if (this.contactClosing) return;
    const overlay = this.contactOverlay()?.nativeElement;
    const dialog = this.contactDialog()?.nativeElement;
    const close = () => {
      this.sectionNav.closeContact();
      this.contactClosing = false;
      afterNextRender(() => this.contactTrigger?.focus({ preventScroll: true }), { injector: this.injector });
    };
    if (overlay && dialog) {
      this.contactClosing = true;
      this.gsapAnimation.modalClose(overlay, dialog, close, 'contact');
    } else {
      close();
    }
  }

  closeProjectModal(): void {
    this.sectionNav.closeProject();
    afterNextRender(() => {
      const host = this.host.nativeElement;
      (host.querySelector<HTMLElement>('.polaroid-frame--active .polaroid-frame__cta') ??
        host.querySelector<HTMLElement>('.projects__title'))?.focus({ preventScroll: true });
    }, { injector: this.injector });
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeContact();
    }
  }

  protected onContactKeydown(event: KeyboardEvent): void {
    const dialog = this.contactDialog()?.nativeElement;
    if (dialog) keepDialogFocus(event, dialog);
  }
}
