import gsap from 'gsap';
import { isReducedMotion } from './reduced-motion';

export function animateHeroEntrance(container: HTMLElement): void {
  if (isReducedMotion()) return;

  // Parallax owns the transforms of the outer artwork layers.
  const background = container.querySelector('.hero__artwork-image--bg');
  const character = container.querySelector('.hero__artwork--body');
  const glow = container.querySelector('.hero__error-glow');
  const headline = container.querySelector('.hero__headline');
  const bio = container.querySelector('.hero__bio');
  const cta = container.querySelector('.hero__cta');

  const timeline = gsap.timeline({ defaults: { ease: 'power2.out' } });
  if (background) timeline.from(background, { scale: 1.04, duration: 0.42 }, 0);
  if (character) timeline.from(character, { opacity: 0.7, duration: 0.36 }, 0);
  if (glow) timeline.from(glow, { opacity: 0.55, duration: 0.28 }, 0.05);
  if (headline) timeline.from(headline, { x: -18, duration: 0.32 }, 0);
  if (bio) timeline.from(bio, { y: 10, duration: 0.28 }, 0.04);
  if (cta) timeline.from(cta, { y: 8, duration: 0.28 }, 0.08);
}
