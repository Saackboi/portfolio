import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, convertToParamMap } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { resolvePublicProject } from './app.routes';
import { PortfolioContentService } from './core/services/portfolio-content.service';

describe('project route resolver', () => {
  it('uses the deployed public catalog and leaves unknown or newly added slugs unresolved', async () => {
    const published = { slug: 'orizon-page' };
    const load = vi.fn();
    TestBed.configureTestingModule({
      providers: [{
        provide: PortfolioContentService,
        useValue: {
          loading: () => false,
          load,
          projects: () => [published, { slug: 'added-after-build' }],
          indexableProjectSlugs: () => new Set([published.slug])
        }
      }]
    });

    const resolve = (slug: string) => TestBed.runInInjectionContext(() => resolvePublicProject(
      { paramMap: convertToParamMap({ slug }) } as ActivatedRouteSnapshot,
      {} as RouterStateSnapshot
    ));

    await expect(resolve('orizon-page')).resolves.toBe(published);
    await expect(resolve('unknown')).resolves.toBeUndefined();
    await expect(resolve('added-after-build')).resolves.toBeUndefined();
    expect(load).not.toHaveBeenCalled();
  });
});
