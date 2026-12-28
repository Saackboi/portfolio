import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  OnInit,
  afterNextRender,
  effect,
  inject,
  viewChild
} from '@angular/core';

import { keepDialogFocus } from '../../core/animations/dialog-focus';
import { GsapAnimationService } from '../../core/services/gsap-animation.service';
import { PortfolioContentService } from '../../core/services/portfolio-content.service';
import { SectionNavigationService } from '../../core/services/section-navigation.service';
import { SeoService } from '../../core/services/seo.service';

import { AboutSectionComponent } from './about/about-section.component';
import { ContactSectionComponent } from './contact/contact-section.component';
import { HeroComponent } from './hero/hero.component';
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
  styleUrl: './landing.page.css'
})
export class LandingPage implements OnInit {
  private readonly seo = inject(SeoService);
  private readonly sectionNav = inject(SectionNavigationService);
  private readonly gsapAnimation = inject(GsapAnimationService);
  private readonly portfolioContent = inject(PortfolioContentService);

  protected readonly activeSection = this.sectionNav.activeSection;
  protected readonly isContactOpen = this.sectionNav.isContactOpen;
  protected readonly activeProjectSlug = this.sectionNav.activeProjectSlug;
  protected readonly projects = this.portfolioContent.projects;
  protected readonly techStack = this.portfolioContent.techStack;

  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  private readonly contactOverlay = viewChild<ElementRef<HTMLElement>>('contactOverlay');
  private readonly contactDialog = viewChild<ElementRef<HTMLElement>>('contactDialog');
  private contactTrigger?: HTMLElement;
  private mountedContact?: HTMLElement;
  protected contactClosing = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.mountedContact) this.gsapAnimation.stop(this.mountedContact);
    });
    effect(() => {
      const overlay = this.contactOverlay()?.nativeElement;
      const dialog = this.contactDialog()?.nativeElement;
      if (overlay && dialog) {
        afterNextRender(() => {
          if (this.contactOverlay()?.nativeElement !== overlay || this.contactClosing) return;
          this.mountedContact = overlay;
          this.gsapAnimation.modalOpen(overlay, dialog);
          dialog.querySelector<HTMLElement>('.contact-overlay__close')?.focus({ preventScroll: true });
        }, { injector: this.injector });
      } else if (this.mountedContact) {
        this.gsapAnimation.stop(this.mountedContact);
        this.mountedContact = undefined;
        this.contactClosing = false;
      }
    });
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
      this.gsapAnimation.modalClose(overlay, dialog, close);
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
