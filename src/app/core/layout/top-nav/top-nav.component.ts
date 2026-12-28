import { Component, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { GsapAnimationService } from '../../services/gsap-animation.service';
import { SectionId, SectionNavigationService } from '../../services/section-navigation.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-top-nav',
  standalone: true,
  templateUrl: './top-nav.component.html',
  styleUrl: './top-nav.component.css'
})
export class TopNavComponent {
  private readonly theme = inject(ThemeService);
  private readonly sectionNav = inject(SectionNavigationService);
  private readonly gsapAnimation = inject(GsapAnimationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly activeSection = this.sectionNav.activeSection;
  protected readonly isDark = this.theme.isDark;
  protected readonly isMenuOpen = signal(false);
  private readonly mobileToggle = viewChild<ElementRef<HTMLButtonElement>>('mobileToggle');

  navigateTo(section: SectionId, event?: Event): void {
    if (event?.currentTarget instanceof HTMLElement) {
      this.gsapAnimation.jellyTap(event.currentTarget);
    }
    if (this.route.firstChild?.snapshot.routeConfig?.path === '**') {
      void this.router.navigate(['/'], { fragment: section });
    } else {
      this.sectionNav.setSection(section);
    }
    this.closeMenu();
  }

  openContact(event?: Event): void {
    event?.preventDefault();
    if (event?.currentTarget instanceof HTMLElement) {
      this.gsapAnimation.jellyTap(event.currentTarget);
    }
    if (this.route.firstChild?.snapshot.routeConfig?.path === '**') {
      void this.router.navigate(['/'], { fragment: 'contacto' });
    } else {
      this.sectionNav.openContact();
    }
    this.closeMenu();
  }

  toggleTheme(event?: MouseEvent): void {
    if (event?.currentTarget instanceof HTMLElement) {
      this.gsapAnimation.jellyTap(event.currentTarget);
    }
    this.theme.toggle();
  }

  toggleMenu(): void {
    this.isMenuOpen.update((open) => !open);
  }

  closeMenu(): void {
    if (!this.isMenuOpen()) return;
    this.isMenuOpen.set(false);
    this.mobileToggle()?.nativeElement.focus({ preventScroll: true });
  }

  @HostListener('keydown.escape')
  protected onEscape(): void {
    this.closeMenu();
  }
}
