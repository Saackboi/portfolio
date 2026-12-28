import { inject } from '@angular/core';
import { ResolveFn, Routes } from '@angular/router';

import { ShellComponent } from './core/layout/shell/shell.component';
import { ProjectCard } from './core/models/portfolio-content.model';
import { PortfolioContentService } from './core/services/portfolio-content.service';

export const resolvePublicProject: ResolveFn<ProjectCard | undefined> = async (route) => {
  const catalog = inject(PortfolioContentService);
  if (catalog.loading()) await catalog.load();
  const slug = route.paramMap.get('slug');
  return slug && catalog.indexableProjectSlugs().has(slug)
    ? catalog.projects().find(project => project.slug === slug)
    : undefined;
};

export const routes: Routes = [
  {
    path: '',
    component: ShellComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./features/landing/landing.page').then((m) => m.LandingPage)
      },
      {
        path: 'projects/:slug',
        pathMatch: 'full',
        redirectTo: (route) => `/#proyecto-${route.params['slug']}`
      },
      {
        // Client-side fallback. Integrate the static HTTP 404 after PR #106.
        path: '**',
        title: '404 · Página no encontrada | Koji',
        loadComponent: () => import('./features/not-found/not-found.page').then((m) => m.NotFoundPage)
      }
    ]
  }
];
