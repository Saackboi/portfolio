import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { describe, expect, it } from 'vitest';

import { SocialBoardComponent } from '../../contact/social-board/social-board.component';
import { KnowMeComponent } from './know-me.component';
import { serializeJsonLd } from './profile-structured-data.directive';

@Component({
  selector: 'app-test-profile',
  imports: [KnowMeComponent, SocialBoardComponent],
  template: '<app-know-me /><app-social-board />'
})
class TestProfileComponent {}

describe('profile structured data', () => {
  it('publishes the visible profile identity in the initial rendered HTML', async () => {
    const html = await renderApplication(
      (context) =>
        bootstrapApplication(TestProfileComponent, { providers: [provideServerRendering()] }, context),
      {
        document: '<!doctype html><html><head></head><body><app-test-profile></app-test-profile></body></html>',
        url: 'https://kojidev.me/'
      }
    );
    const initialDocument = new DOMParser().parseFromString(html, 'text/html');
    const scripts = initialDocument.head.querySelectorAll('script[type="application/ld+json"]');

    expect(scripts).toHaveLength(1);
    const profile = JSON.parse(scripts[0].textContent!);
    const githubUrl = 'https://github.com/Saackboi';
    const linkedInUrl = 'https://www.linkedin.com/in/kevinsanchez06';
    expect(profile).toEqual({
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      '@id': 'https://kojidev.me/#profile',
      url: 'https://kojidev.me/',
      mainEntity: {
        '@type': 'Person',
        '@id': 'https://kojidev.me/#person',
        url: 'https://kojidev.me/',
        name: 'Kevin Sánchez',
        alternateName: 'Koji',
        jobTitle: 'Desarrollador Full-Stack',
        description: 'Me especializo en construir sistemas completos para negocios que necesitan algo más que una página web.',
        sameAs: [githubUrl, linkedInUrl],
        affiliation: {
          '@type': 'Organization',
          name: 'ORIZON',
          url: 'https://orizonteam.tech/'
        }
      }
    });
    expect(initialDocument.querySelector('.know-me__body p')?.textContent).toContain(
      'Kevin Sánchez, Desarrollador Full-Stack.'
    );
    expect(initialDocument.querySelector('.know-me__body')?.textContent).toContain(
      profile.mainEntity.description
    );
    for (const url of [githubUrl, linkedInUrl, 'https://orizonteam.tech/#']) {
      expect(initialDocument.querySelector(`a[href="${url}"]`)).not.toBeNull();
    }
  });

  it('round-trips closing script text without emitting HTML markup', () => {
    const data = { name: '</sCrIpT><script>alert(1)</script>' };
    const serialized = serializeJsonLd(data);
    expect(serialized).not.toContain('<');
    expect(JSON.parse(serialized)).toEqual(data);
  });
});
