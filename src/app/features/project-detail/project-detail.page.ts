import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { ProjectCard } from '../../core/models/portfolio-content.model';
import { projectPath } from '../../core/models/project-route';
import { SeoService } from '../../core/services/seo.service';
import { ProjectDetailCtaComponent } from './cta/project-detail-cta.component';
import { ProjectDetailFootageComponent } from './footage/project-detail-footage.component';
import { ProjectDetailHeroComponent } from './hero/project-detail-hero.component';
import { ProjectDetailNavComponent } from './nav/project-detail-nav.component';
import { NotFoundComponent } from './not-found.component';
import { ProjectDetailScopeComponent } from './scope/project-detail-scope.component';
import { ProjectDetailTechComponent } from './tech/project-detail-tech.component';

@Component({
  selector: 'app-project-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ProjectDetailNavComponent,
    ProjectDetailHeroComponent,
    ProjectDetailScopeComponent,
    ProjectDetailTechComponent,
    ProjectDetailFootageComponent,
    ProjectDetailCtaComponent,
    NotFoundComponent
  ],
  templateUrl: './project-detail.page.html',
  styleUrl: '../../shared/styles/project-detail.shared.css'
})
export class ProjectDetailPage {
  private readonly data = toSignal(inject(ActivatedRoute).data, { requireSync: true });
  private readonly seo = inject(SeoService);
  protected readonly project = computed(() => this.data()['project'] as ProjectCard | undefined);

  constructor() {
    effect(() => {
      const project = this.project();
      if (!project?.slug) return;

      const title = `${project.title} | Kevin Sánchez`;
      const description = project.description.trim() || project.longDescription?.trim() || '';
      const url = projectPath(project.slug);
      const images = [project.heroImage, project.image, ...(project.gallery?.map(shot => shot.src) ?? [])];
      const image = images.find(src => src && !src.startsWith('data:'))
        ?? (images.some(src => src?.startsWith('data:')) ? `${url}social-preview.jpg` : '/og-image.jpg');

      this.seo.setTitle(title);
      this.seo.setDescription(description);
      this.seo.setOpenGraph({ title, description, image, url });
    });
  }
}
