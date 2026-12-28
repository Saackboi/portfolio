import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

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
export class ProjectDetailPage implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly publicOrigin = 'https://kojidev.me';
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly portfolioContent = inject(PortfolioContentService);
  private readonly seo = inject(SeoService);
  protected readonly project = computed(() => this.data()['project'] as ProjectCard | undefined);

  constructor() {
    effect(() => {
      const project = this.project();
      if (!project?.slug) return;

      const title = `${project.title} | Kevin Sánchez`;
      const description = project.longDescription || project.description;
      const image = this.resolveProjectImage(project);
      const url = `${this.publicOrigin}/projects/${project.slug ?? ''}`;

      this.seo.setTitle(title);
      this.seo.setDescription(description);
      this.seo.setOpenGraph({ title, description, image, url });
    });
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.slug.set(params.get('slug') ?? '');
    });
  }

  private resolveProjectImage(project: ProjectCard): string {
    const fallback = `${this.publicOrigin}/assets/projects/detail/self/self-03.png`;
    if (project.heroImage) {
      return this.normalizeAssetUrl(project.heroImage, fallback);
    }
    if (project.image) {
      return this.normalizeAssetUrl(project.image, fallback);
    }
    if (project.gallery?.length && project.gallery[0].src) {
      return this.normalizeAssetUrl(project.gallery[0].src, fallback);
    }
    return fallback;
  }

  private normalizeAssetUrl(value: string, fallback: string): string {
    if (!value) return fallback;
    if (value.startsWith('http://') || value.startsWith('https://')) return value;
    if (value.startsWith('/')) return `${this.publicOrigin}${value}`;
    return `${this.publicOrigin}/${value}`;
  }
}
