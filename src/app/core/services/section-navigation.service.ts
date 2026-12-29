import { DestroyRef, Injectable, PLATFORM_ID, afterNextRender, inject, signal } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';

export type SectionId = 'inicio' | 'sobre-mi' | 'proyectos';

const sectionOrder: readonly SectionId[] = ['inicio', 'sobre-mi', 'proyectos'];

@Injectable({ providedIn: 'root' })
export class SectionNavigationService {
  private readonly view = isPlatformBrowser(inject(PLATFORM_ID)) ? inject(DOCUMENT).defaultView : null;

  readonly activeSection = signal<SectionId>('inicio');
  readonly transitionDirection = signal(0);
  readonly isContactOpen = signal(false);
  readonly activeProjectSlug = signal<string | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.initFromHash(false);
      const view = this.view;
      const onHashChange = () => this.initFromHash();
      view?.addEventListener('hashchange', onHashChange);
      destroyRef.onDestroy(() => view?.removeEventListener('hashchange', onHashChange));
    });
  }

  private initFromHash(animate = true): void {
    if (!this.view) return;
    this.syncFromFragment(this.view.location.hash.slice(1), animate);
  }

  syncFromFragment(hash: string, animate: boolean): void {
    if (hash === 'contacto') {
      this.isContactOpen.set(true);
      return;
    }
    if (hash.startsWith('proyecto-')) {
      this.isContactOpen.set(false);
      if (!animate || this.activeSection() !== 'proyectos') this.activateSection('proyectos', animate);
      this.activeProjectSlug.set(hash.slice('proyecto-'.length));
      return;
    }
    if (hash === 'sobre-mi' || hash === 'proyectos' || hash === 'inicio') {
      this.isContactOpen.set(false);
      if (!animate || this.activeSection() !== hash) this.activateSection(hash, animate);
      this.activeProjectSlug.set(null);
    }
  }

  setSection(section: SectionId): void {
    this.activateSection(section);
    this.activeProjectSlug.set(null);
    if (this.view) {
      const newUrl = `${this.view.location.pathname}#${section}`;
      this.view.history.replaceState(null, '', newUrl);
    }
  }

  private activateSection(section: SectionId, animate = true): void {
    const distance = sectionOrder.indexOf(section) - sectionOrder.indexOf(this.activeSection());
    this.transitionDirection.set(animate ? Math.sign(distance) : 0);
    this.activeSection.set(section);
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
    if (this.view) {
      const newUrl = `${this.view.location.pathname}#proyecto-${slug}`;
      this.view.history.replaceState(null, '', newUrl);
    }
  }

  closeProject(): void {
    this.activeProjectSlug.set(null);
    if (this.view) {
      const newUrl = `${this.view.location.pathname}#proyectos`;
      this.view.history.replaceState(null, '', newUrl);
    }
  }
}
