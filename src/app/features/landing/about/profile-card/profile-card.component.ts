import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, effect, inject, signal, viewChild
} from '@angular/core';

import { SectionNavigationService } from '../../../../core/services/section-navigation.service';

@Component({
  selector: 'app-profile-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-card.component.html',
  styleUrl: './profile-card.component.css'
})
export class ProfileCardComponent {
  private readonly navigation = inject(SectionNavigationService);
  private readonly injector = inject(Injector);
  private readonly contactButton = viewChild.required<ElementRef<HTMLButtonElement>>('contactButton');
  private readonly restoreFocus = signal(false);

  constructor() {
    effect(() => {
      if (!this.restoreFocus() || this.navigation.isContactOpen()) return;
      this.restoreFocus.set(false);
      afterNextRender(() => {
        const button = this.contactButton().nativeElement;
        const document = button.ownerDocument;
        if (document.activeElement === document.body) button.focus({ preventScroll: true });
      }, { injector: this.injector });
    });
  }

  protected openContact(): void {
    this.restoreFocus.set(true);
    this.navigation.openContact();
  }

  protected tilt(event: PointerEvent): void {
    const card = event.currentTarget as HTMLElement;
    const view = card.ownerDocument.defaultView;
    if (event.pointerType !== 'mouse' || !view?.matchMedia(
      '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
    ).matches) return;

    const bounds = card.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    card.style.setProperty('--tilt-x', `${(0.5 - y) * 12}deg`);
    card.style.setProperty('--tilt-y', `${(x - 0.5) * 14}deg`);
    card.style.setProperty('--shift-x', `${(0.5 - x) * 12}px`);
    card.style.setProperty('--shift-y', `${(0.5 - y) * 12}px`);
    card.style.setProperty('--glare-x', `${x * 100}%`);
    card.style.setProperty('--glare-y', `${y * 100}%`);
    card.style.setProperty('--glare-angle', `${115 + (x - y) * 55}deg`);
  }

  protected resetTilt(event: PointerEvent): void {
    const card = event.currentTarget as HTMLElement;
    for (const name of ['--tilt-x', '--tilt-y', '--shift-x', '--shift-y', '--glare-x', '--glare-y', '--glare-angle']) {
      card.style.removeProperty(name);
    }
  }
}
