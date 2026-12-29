import { ApplicationConfig, inject, mergeApplicationConfig, provideAppInitializer } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';

import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { PortfolioContentService } from './core/services/portfolio-content.service';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    // Fetch public Firestore content before SSG serializes the static HTML.
    provideAppInitializer(() => inject(PortfolioContentService).load(0))
  ]
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
