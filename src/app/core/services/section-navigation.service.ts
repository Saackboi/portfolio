import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, afterNextRender, inject, signal } from '@angular/core';

export type SectionId = 'inicio' | 'sobre-mi' | 'proyectos';

@Injectable({ providedIn: 'root' })
export class SectionNavigationService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly activeSection = signal<SectionId>('inicio');
  readonly isContactOpen = signal(false);
  readonly activeProjectSlug = signal<string | null>(null);

  constructor() {
    if (this.isBrowser) {
      // Defer hash sync until after initial hydration so SSR and first client render match.
      afterNextRender(() => {
        this.initFromHash();
        this.document.defaultView?.addEventListener('hashchange', () => this.initFromHash());
      });
    }
  }

  private initFromHash(): void {
    const view = this.document.defaultView;
    if (!this.isBrowser || !view) return;
    const hash = view.location.hash.replace('#', '');
    if (hash === 'contacto') {
      this.isContactOpen.set(true);
      return;
    }
    if (hash.startsWith('proyecto-')) {
      const slug = hash.replace('proyecto-', '');
      this.activeSection.set('proyectos');
      this.activeProjectSlug.set(slug);
      return;
    }
    if (hash === 'sobre-mi' || hash === 'proyectos' || hash === 'inicio') {
      this.activeSection.set(hash as SectionId);
      this.activeProjectSlug.set(null);
    }
  }

  setSection(section: SectionId): void {
    this.activeSection.set(section);
    this.activeProjectSlug.set(null);
    const view = this.document.defaultView;
    if (this.isBrowser && view) {
      const newUrl = `${view.location.pathname}#${section}`;
      view.history.replaceState(null, '', newUrl);
    }
  }

  openContact(): void {
    this.isContactOpen.set(true);
  }

  closeContact(): void {
    this.isContactOpen.set(false);
  }

  toggleContact(): void {
    this.isContactOpen.update((open) => !open);
  }

  openProject(slug: string): void {
    this.activeProjectSlug.set(slug);
    const view = this.document.defaultView;
    if (this.isBrowser && view) {
      const newUrl = `${view.location.pathname}#proyecto-${slug}`;
      view.history.replaceState(null, '', newUrl);
    }
  }

  closeProject(): void {
    this.activeProjectSlug.set(null);
    const view = this.document.defaultView;
    if (this.isBrowser && view) {
      const newUrl = `${view.location.pathname}#proyectos`;
      view.history.replaceState(null, '', newUrl);
    }
  }
}
