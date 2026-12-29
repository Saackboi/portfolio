import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { afterEach, describe, expect, it } from 'vitest';

import { SeoService } from './seo.service';

describe('SeoService', () => {
  afterEach(() => {
    document.querySelectorAll("link[rel='canonical']").forEach((el) => el.remove());
  });

  it('updates title, meta tags, and canonical link via injected DOCUMENT', () => {
    TestBed.configureTestingModule({
      providers: [SeoService]
    });

    const seo = TestBed.inject(SeoService);
    const title = TestBed.inject(Title);
    const meta = TestBed.inject(Meta);
    const doc = TestBed.inject(DOCUMENT);

    seo.setTitle('Portfolio | Test');
    seo.setDescription('Descripción de prueba');
    seo.setOpenGraph({
      title: 'OG Title',
      description: 'OG Desc',
      image: '/og-image.jpg',
      url: '/'
    });

    expect(title.getTitle()).toBe('Portfolio | Test');
    expect(meta.getTag("name='description'")?.content).toBe('Descripción de prueba');
    expect(meta.getTag("property='og:title'")?.content).toBe('OG Title');
    expect(meta.getTag("property='og:image'")?.content).toBe('https://kojidev.me/og-image.jpg');

    const canonical = doc.querySelector("link[rel='canonical']");
    expect(canonical?.getAttribute('href')).toBe('https://kojidev.me/');
  });
});
