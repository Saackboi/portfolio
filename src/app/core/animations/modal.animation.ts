import gsap from 'gsap';
import { isReducedMotion } from './reduced-motion';

export type ModalMotion = 'dialog' | 'contact';

export function animateModalOpen(
  overlay: HTMLElement,
  dialog: HTMLElement,
  motion: ModalMotion = 'dialog'
): void {
  if (!overlay || !dialog || isReducedMotion()) return;

  gsap.killTweensOf([overlay, dialog]);

  const contact = motion === 'contact';
  const tl = gsap.timeline();
  tl.fromTo(
    overlay,
    { opacity: 0.65 },
    { opacity: 1, duration: contact ? 0.18 : 0.15, ease: 'power1.out' }
  ).fromTo(
    dialog,
    {
      opacity: 0.8,
      y: contact ? 16 : 10,
      scale: contact ? 0.99 : 0.98
    },
    {
      opacity: 1,
      y: 0,
      scale: 1,
      duration: contact ? 0.22 : 0.18,
      ease: 'power2.out',
      clearProps: 'transform,opacity'
    },
    contact ? 0 : '-=0.08'
  );
}

export function animateModalClose(
  overlay: HTMLElement,
  dialog: HTMLElement,
  onComplete: () => void,
  motion: ModalMotion = 'dialog'
): void {
  if (!overlay || !dialog || isReducedMotion()) {
    onComplete();
    return;
  }

  gsap.killTweensOf([overlay, dialog]);

  const contact = motion === 'contact';
  const tl = gsap.timeline({ onComplete });
  tl.to(dialog, {
    opacity: 0,
    y: contact ? 12 : 8,
    scale: contact ? 0.99 : 0.98,
    duration: contact ? 0.15 : 0.12,
    ease: 'power2.in'
  }).to(
    overlay,
    {
      opacity: 0,
      duration: contact ? 0.15 : 0.12,
      ease: 'power1.in'
    },
    contact ? 0 : '-=0.08'
  );
}
