import gsap from 'gsap';
import { isReducedMotion } from './reduced-motion';

export function animateDeskEntrance(container: HTMLElement): void {
  if (!container || isReducedMotion()) return;

  const realStage = container.querySelector(
    '.projects__stage:not(.projects__stage--loading)'
  ) as HTMLElement | null;
  if (!realStage) return;

  const cards = realStage.querySelectorAll('.polaroid-frame:not(.polaroid-frame--skeleton)');
  if (cards.length === 0) return;

  const activeCard = realStage.querySelector(
    '.polaroid-frame--active:not(.polaroid-frame--skeleton)'
  ) as HTMLElement | null;
  const sideCards = realStage.querySelectorAll(
    '.polaroid-frame--left:not(.polaroid-frame--skeleton), .polaroid-frame--right:not(.polaroid-frame--skeleton)'
  );
  const tapes = activeCard ? activeCard.querySelectorAll('.polaroid-frame__tape') : [];
  const cta = activeCard
    ? (activeCard.querySelector('.polaroid-frame__cta') as HTMLElement | null)
    : null;
  const hud = container.querySelector(
    '.projects__hud:not(.projects__hud--skeleton)'
  ) as HTMLElement | null;
  const navBtns = realStage.querySelectorAll('.projects__nav-btn');

  // Kill existing tweens
  gsap.killTweensOf([cards, tapes, cta, hud, navBtns]);

  // Set initial subtle pre-reveal state without disturbing header or layout geometry
  if (activeCard) {
    gsap.set(activeCard, { opacity: 0, y: 12, scale: 0.985 });
  }

  if (sideCards.length > 0) {
    gsap.set(sideCards, {
      opacity: 0,
      y: 32,
      scale: 0.8,
      rotation: (_i, el) => (el.classList.contains('polaroid-frame--left') ? -6.5 : 6.5)
    });
  }

  if (tapes.length > 0) {
    gsap.set(tapes, { opacity: 0, scale: 1.2 });
  }

  if (cta) {
    gsap.set(cta, { opacity: 0, scale: 0.96 });
  }

  if (hud) {
    gsap.set(hud, { opacity: 0 });
  }

  if (navBtns.length > 0) {
    gsap.set(navBtns, { opacity: 0 });
  }

  // Brief, smooth entrance toward the first ready card
  const tl = gsap.timeline({
    defaults: { ease: 'power2.out' },
    onComplete: () => {
      gsap.set(cards, { clearProps: 'transform,opacity' });
      if (tapes.length > 0) gsap.set(tapes, { clearProps: 'transform,opacity' });
      if (cta) gsap.set(cta, { clearProps: 'transform,opacity' });
      if (hud) gsap.set(hud, { clearProps: 'opacity' });
      if (navBtns.length > 0) gsap.set(navBtns, { clearProps: 'opacity' });
    }
  });

  if (activeCard) {
    tl.to(activeCard, {
      opacity: 1,
      y: 0,
      scale: 1,
      duration: 0.3
    });
  }

  if (sideCards.length > 0) {
    tl.to(
      sideCards,
      {
        opacity: 0.72,
        y: 26,
        scale: 0.82,
        duration: 0.32,
        stagger: 0.04
      },
      activeCard ? '-=0.22' : 0
    );
  }

  if (tapes.length > 0) {
    tl.to(
      tapes,
      {
        opacity: 0.85,
        scale: 1,
        duration: 0.22,
        stagger: 0.04
      },
      '-=0.18'
    );
  }

  if (cta) {
    tl.to(
      cta,
      {
        opacity: 1,
        scale: 1,
        duration: 0.22
      },
      '-=0.18'
    );
  }

  if (hud || navBtns.length > 0) {
    tl.to(
      [...(hud ? [hud] : []), ...Array.from(navBtns)],
      {
        opacity: 1,
        duration: 0.24
      },
      '-=0.2'
    );
  }
}
