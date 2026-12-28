import gsap from 'gsap';
import { isReducedMotion } from './reduced-motion';

export function animateCarouselSlide(track: HTMLElement, _direction: number = 1): void {
  if (isReducedMotion()) return;

  const tapes = track.querySelectorAll('.polaroid-frame--active .polaroid-frame__tape');
  if (tapes.length) {
    gsap.from(tapes, { scale: 1.18, y: -6, duration: 0.23, ease: 'back.out(1.5)', stagger: 0.03 });
  }
}
