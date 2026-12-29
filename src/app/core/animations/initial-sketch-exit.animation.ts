import gsap from 'gsap';

export function animateInitialSketchExit(sketch: HTMLElement, onComplete: () => void): void {
  const content = sketch.querySelector('.initial-sketch__content');
  const open = 'ellipse(78% 84% at 50% 50%)';
  const canClip = sketch.ownerDocument.defaultView?.CSS?.supports('clip-path', open);

  gsap.set(sketch, { pointerEvents: 'none' });
  if (content) gsap.to(content, { scale: 0.78, rotation: -6, opacity: 0, duration: 0.24, ease: 'power2.in' });

  if (!canClip || !sketch.animate) {
    gsap.to(sketch, { opacity: 0, duration: 0.24, ease: 'power2.out', onComplete });
    return;
  }

  // Keep the full-screen clip on the browser's animation path while GSAP moves the eye and label.
  const iris = sketch.animate([{ clipPath: open }, { clipPath: 'ellipse(0% 0% at 50% 50%)' }], {
    duration: 360, easing: 'cubic-bezier(0.55, 0.08, 0.32, 0.92)', fill: 'both'
  });
  void iris.finished.then(onComplete, () => {
    if (sketch.isConnected) onComplete();
  });
}
