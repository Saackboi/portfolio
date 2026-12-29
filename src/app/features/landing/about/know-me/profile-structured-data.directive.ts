import { DOCUMENT, isPlatformServer } from '@angular/common';
import { Directive, inject, PLATFORM_ID } from '@angular/core';

import { publicProfile } from '../../public-profile';

const profilePage = {
  '@context': 'https://schema.org',
  '@type': 'ProfilePage',
  '@id': `${publicProfile.url}#profile`,
  url: publicProfile.url,
  mainEntity: {
    '@type': 'Person',
    '@id': `${publicProfile.url}#person`,
    url: publicProfile.url,
    name: publicProfile.name,
    alternateName: publicProfile.alternateName,
    jobTitle: publicProfile.jobTitle,
    description: publicProfile.summary,
    sameAs: [publicProfile.githubUrl, publicProfile.linkedInUrl],
    // The ORIZON site linked from the profile lists Kevin as a co-founder.
    affiliation: {
      '@type': 'Organization',
      name: publicProfile.orizon.name,
      url: publicProfile.orizon.url
    }
  }
};

export function serializeJsonLd(data: object): string {
  // A literal '<' could start a closing script tag during HTML parsing.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

@Directive({})
export class ProfileStructuredDataDirective {
  constructor() {
    if (isPlatformServer(inject(PLATFORM_ID))) {
      const document = inject(DOCUMENT);
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.textContent = serializeJsonLd(profilePage);
      document.head.appendChild(script);
    }
  }
}
