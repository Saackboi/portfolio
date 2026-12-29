import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { SeoService } from '../../core/services/seo.service';

@Component({
  selector: 'app-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto max-w-xl space-y-4 px-6 py-20">
      <h1 class="text-3xl font-bold">Página no encontrada</h1>
      <p>La página que buscas no está disponible.</p>
      <a class="underline" href="/#proyectos">Volver a los proyectos</a>
    </section>
  `
})
export class NotFoundComponent {
  constructor() {
    inject(SeoService).setNotFound();
  }
}
