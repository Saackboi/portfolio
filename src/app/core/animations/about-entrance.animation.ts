import gsap from 'gsap';
import { isReducedMotion } from './reduced-motion';

export function animateAboutEntrance(container: HTMLElement): void {
  if (isReducedMotion()) return;

  const heading = container.querySelector('.about__heading');
  const dossier = container.querySelector('.know-me__dossier');
  const tornSheet = container.querySelector('.know-me__torn-sheet-container');
  const tapes = container.querySelectorAll('.know-me__tape');
  const stickers = container.querySelectorAll('.know-me__sticker');

  const timeline = gsap.timeline({ defaults: { ease: 'power2.out' } });
  if (heading) timeline.from(heading, { y: -12, duration: 0.28 }, 0);
  if (dossier) timeline.from(dossier, { y: -16, duration: 0.34 }, 0);
  if (tornSheet) timeline.from(tornSheet, { y: -12, duration: 0.34 }, 0.04);
  if (tapes.length) timeline.from(tapes, { scale: 1.16, duration: 0.22, stagger: 0.03 }, 0.08);
  if (stickers.length) timeline.from(stickers, { scale: 0.92, duration: 0.24, stagger: 0.03 }, 0.08);
}
