import gsap from 'gsap';
import { isReducedMotion } from './reduced-motion';

export function animateDeskEntrance(container: HTMLElement): void {
  if (isReducedMotion()) return;

  // The carousel's CSS transitions own the card and track transforms.
  const photos = container.querySelectorAll('.projects__real-layer .polaroid-frame__photo-box');
  const hud = container.querySelector('.projects__real-layer .projects__hud');
  const timeline = gsap.timeline({ defaults: { ease: 'power2.out' } });
  if (photos.length) timeline.from(photos, { opacity: 0.72, duration: 0.28 }, 0);
  if (hud) timeline.from(hud, { opacity: 0.8, duration: 0.24 }, 0);
}
