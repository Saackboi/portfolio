import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly baseUrl = 'https://kojidev.me';
  private readonly document = inject(DOCUMENT);

  constructor(
    private readonly title: Title,
    private readonly meta: Meta
  ) {}

  setTitle(titleText: string): void {
    this.title.setTitle(titleText);
  }

  setDescription(description: string): void {
    if (!description) return;
    this.meta.updateTag({ name: 'description', content: description });
  }

  setRobots(content: string | null): void {
    if (content) {
      this.meta.updateTag({ name: 'robots', content });
    } else {
      this.meta.removeTag('name="robots"');
    }
  }

  setOpenGraph(options: { title?: string; description?: string; image?: string; url?: string }): void {
    const { title, description, image, url } = options;
    this.meta.removeTag("name='robots'");
    if (title) {
      this.meta.updateTag({ property: 'og:title', content: title });
      this.meta.updateTag({ name: 'twitter:title', content: title });
      this.meta.updateTag({ itemprop: 'name', content: title }, "itemprop='name'");
    }
    if (description) {
      this.meta.updateTag({ property: 'og:description', content: description });
      this.meta.updateTag({ name: 'twitter:description', content: description });
      this.meta.updateTag({ itemprop: 'description', content: description }, "itemprop='description'");
    }
    if (image) {
      const fullImage = image.startsWith('http')
        ? image
        : `${this.baseUrl}${image.startsWith('/') ? '' : '/'}${image}`;
      this.meta.updateTag({ property: 'og:image', content: fullImage });
      this.meta.updateTag({ name: 'twitter:image', content: fullImage });
      this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
      this.meta.updateTag({ itemprop: 'image', content: fullImage }, "itemprop='image'");
      this.document.querySelector("link[rel='image_src']")?.setAttribute('href', fullImage);
    }
    if (url) {
      const fullUrl = url.startsWith('http')
        ? url
        : `${this.baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
      this.meta.updateTag({ property: 'og:url', content: fullUrl });
      this.setCanonical(fullUrl);
    }
  }

  setNotFound(): void {
    this.setTitle('Página no encontrada | Kevin Sánchez');
    this.setDescription('La página que buscas no está disponible.');
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
    this.meta.removeTag("property='og:url'");
    this.document.querySelector("link[rel='canonical']")?.remove();
  }

  setCanonical(url: string): void {
    if (!url) return;
    const fullUrl = url.startsWith('http')
      ? url
      : `${this.baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
    let link: HTMLLinkElement | null = this.document.querySelector("link[rel='canonical']");
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', fullUrl);
  }
}
