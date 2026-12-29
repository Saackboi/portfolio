import { inject } from '@angular/core';
import { PrerenderFallback, RenderMode, ServerRoute } from '@angular/ssr';

import { getProjectPrerenderParams } from './core/models/project-route';
import { PortfolioContentService } from './core/services/portfolio-content.service';

export const serverRoutes: ServerRoute[] = [
  {
    path: '',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'projects/:slug',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.None,
    async getPrerenderParams() {
      const catalog = inject(PortfolioContentService);
      await catalog.load();
      return getProjectPrerenderParams(catalog.projects());
    }
  },
  {
    path: '**',
    renderMode: RenderMode.Client
  }
];
