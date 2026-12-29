import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

const sectionBackgrounds = {
  light: ['/assets/backgrounds/bg_tablero_light.webp', '/assets/backgrounds/bg_desk_light.webp'],
  dark: ['/assets/backgrounds/bg_tablero_night.webp', '/assets/backgrounds/bg_desk_night.webp']
};

@Injectable({ providedIn: 'root' })
export class LandingBackgroundsService {
  private readonly document = inject(DOCUMENT);
  private readonly decodedImages: HTMLImageElement[] = [];
  private started = false;

  warm(): void {
    const view = this.document.defaultView;
    if (this.started || !view) return;
    this.started = true;

    const start = () => {
      const dark = this.document.documentElement.classList.contains('dark');
      const queue = [
        ...sectionBackgrounds[dark ? 'dark' : 'light'],
        ...sectionBackgrounds[dark ? 'light' : 'dark']
      ];

      const loadNext = () => {
        const url = queue.shift();
        if (!url) return;
        const image = this.document.createElement('img');
        image.fetchPriority = 'low';
        image.decoding = 'async';
        image.onload = async () => {
          image.onload = null;
          image.onerror = null;
          try {
            await image.decode();
            this.decodedImages.push(image);
          } catch {
            // The section can still resolve its CSS background normally.
          } finally {
            idle();
          }
        };
        image.onerror = () => idle();
        image.src = url;
      };

      const idle = () => {
        if (!queue.length) return;
        if (typeof view.requestIdleCallback === 'function') view.requestIdleCallback(loadNext, { timeout: 2000 });
        else view.setTimeout(loadNext, 200);
      };
      idle();
    };

    if (this.document.readyState === 'complete') start();
    else view.addEventListener('load', start, { once: true });
  }
}
