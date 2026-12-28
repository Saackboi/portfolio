import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, effect, inject, signal, viewChild
} from '@angular/core';

import { SectionNavigationService } from '../../../../core/services/section-navigation.service';
import { HERO_CHARACTER_TIMELINE } from '../../hero/hero-character.timeline';

const { durationMs: glitchCycle, exposures } = HERO_CHARACTER_TIMELINE;
// Use the final burst of four 83ms exposures from the hero timeline.
const glitchStart = exposures[12].startMs;
const glitchWindow = exposures[16].startMs - glitchStart;

@Component({
  selector: 'app-profile-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-card.component.html',
  styleUrls: ['../../contact-control.css', './profile-card.component.css']
})
export class ProfileCardComponent {
  private readonly navigation = inject(SectionNavigationService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contactButton = viewChild.required<ElementRef<HTMLButtonElement>>('contactButton');
  private readonly avatar = viewChild.required<ElementRef<HTMLImageElement>>('avatar');
  private readonly alternate = viewChild.required<ElementRef<HTMLImageElement>>('alternate');
  private readonly restoreFocus = signal(false);
  protected readonly glitchActive = signal(false);
  protected readonly alternateVisible = signal(false);
  protected readonly glitchDuration = `${glitchWindow}ms`;

  constructor() {
    afterNextRender(() => this.setupGlitch());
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

  private setupGlitch(): void {
    const avatar = this.avatar().nativeElement;
    const alternate = this.alternate().nativeElement;
    const document = avatar.ownerDocument;
    const window = document.defaultView;
    if (!window?.matchMedia) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = !window.IntersectionObserver;
    let ready = false;
    let timer: number | undefined;
    const stop = () => {
      window.clearTimeout(timer);
      timer = undefined;
      this.glitchActive.set(false);
      this.alternateVisible.set(false);
    };
    const start = (delay: number) => {
      timer = window.setTimeout(() => {
        this.glitchActive.set(true);
        timer = window.setTimeout(() => {
          this.alternateVisible.set(true);
          timer = window.setTimeout(() => {
            this.alternateVisible.set(false);
            timer = window.setTimeout(() => {
              this.glitchActive.set(false);
              start(glitchCycle - glitchWindow);
            }, glitchWindow / 8);
          }, glitchWindow * 3 / 8);
        }, glitchWindow / 2);
      }, delay);
    };
    const sync = () => {
      if (!ready || !visible || document.hidden || motion.matches) stop();
      else if (timer === undefined) start(glitchStart);
    };
    const observer = window.IntersectionObserver
      ? new window.IntersectionObserver(([entry]) => {
          visible = entry.intersectionRatio >= 0.25;
          sync();
        }, { threshold: 0.25 })
      : undefined;

    observer?.observe(avatar.parentElement!);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    void Promise.all([avatar.decode(), alternate.decode()]).then(() => {
      if (this.destroyRef.destroyed) return;
      ready = true;
      sync();
    }, () => undefined);
    this.destroyRef.onDestroy(() => {
      stop();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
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
