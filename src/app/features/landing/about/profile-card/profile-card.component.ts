import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, effect, inject, signal, viewChild
} from '@angular/core';

import { SectionNavigationService } from '../../../../core/services/section-navigation.service';
import { HERO_CHARACTER_TIMELINE } from '../../hero/hero-character.timeline';

import { publicProfile } from '../../public-profile';

const { durationMs: glitchCycle, exposures } = HERO_CHARACTER_TIMELINE;
// Use the final burst of four 83ms exposures from the hero timeline.
const glitchStart = exposures[12].startMs;
const glitchWindow = exposures[16].startMs - glitchStart;


// Public links and brand marks from the contact board.
const PROFILE_SOCIALS = [
  {
    label: 'GitHub',
    href: publicProfile.githubUrl,
    iconPath: 'M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.05 11.05 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.39-5.27 5.68.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z'
  },
  {
    label: 'LinkedIn',
    href: publicProfile.linkedInUrl,
    iconPath: 'M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.6V19.5H20.44V13.02Z'
  },
  {
    label: 'Instagram',
    href: 'https://www.instagram.com/code.koji/',
    iconPath: 'M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5Zm8.95 1.35a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 1.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z'
  }
];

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
  protected readonly socials = signal(PROFILE_SOCIALS);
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
