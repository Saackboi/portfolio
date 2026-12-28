import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input
} from '@angular/core';

import { GsapAnimationService } from '../../../core/services/gsap-animation.service';
import { KnowMeComponent } from './know-me/know-me.component';

@Component({
  selector: 'app-about-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KnowMeComponent],
  templateUrl: './about-section.component.html',
  styleUrl: './about-section.component.css'
})
export class AboutSectionComponent {
  readonly isActive = input<boolean>(true);

  private readonly gsapAnimation = inject(GsapAnimationService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);
  private hasPlayedEntrance = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.gsapAnimation.stop(this.host.nativeElement));
    afterNextRender(() => {
      this.gsapAnimation.aboutEntrance(this.host.nativeElement);
    });
  }
}
