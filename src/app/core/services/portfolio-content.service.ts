import { computed, Injectable, signal } from '@angular/core';
import { initializeApp } from 'firebase/app';
import { collection, getDocs, getFirestore, orderBy, query } from 'firebase/firestore/lite';

import { environment } from '../../../environments/environment';
import { PortfolioPayload, ProjectCard, TechCategory } from '../models/portfolio-content.model';

@Injectable({ providedIn: 'root' })
export class PortfolioContentService {
  private readonly app = initializeApp(environment.firebase);
  private readonly db = getFirestore(this.app);
  private readonly emptyPayload: PortfolioPayload = { projects: [], techStack: [] };

  private readonly data = signal<PortfolioPayload>(this.emptyPayload);
  private readonly loadingState = signal(true);
  private readonly loadedState = signal(false);
  private readonly errorState = signal<string | null>(null);
  private loadPromise: Promise<void> | null = null;

  readonly projects = computed(() =>
    this.data().projects
  );

  readonly techStack = computed(() =>
    this.data().techStack
  );

  readonly loading = computed(() =>
    this.loadingState()
  );

  readonly error = computed(() =>
    this.errorState()
  );

  async load(minDurationMs = 0): Promise<void> {
    if (this.loadedState()) {
      return;
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.loadPromise = this.executeLoad(minDurationMs);
    try {
      await this.loadPromise;
    } finally {
      this.loadPromise = null;
    }
  }

  private async executeLoad(minDurationMs: number): Promise<void> {
    this.loadingState.set(true);
    this.errorState.set(null);
    const start = Date.now();

    try {
      const projectsQuery = query(collection(this.db, 'projects'), orderBy('order', 'asc'));
      const techQuery = query(collection(this.db, 'techStack'), orderBy('order', 'asc'));

      const [projectsSnap, techSnap] = await Promise.all([
        getDocs(projectsQuery),
        getDocs(techQuery)
      ]);

      const toWebp = (url?: string) => {
        if (!url) return '';
        if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
          return url;
        }
        return url.replace(/\.(png|jpg|jpeg|jfif)$/i, '.webp');
      };

      const projects = projectsSnap.docs.map(doc => {
        const p = doc.data() as ProjectCard;
        return {
          ...p,
          image: toWebp(p.image),
          heroImage: toWebp(p.heroImage),
          archImage: toWebp(p.archImage),
          gallery: p.gallery?.map(g => ({ ...g, src: toWebp(g.src) })) || []
        };
      });

      const techStack = techSnap.docs.map(doc => doc.data() as TechCategory);

      this.data.set({
        projects: projects.length > 0 ? projects : this.emptyPayload.projects,
        techStack: techStack.length > 0 ? techStack : this.emptyPayload.techStack
      });
    } catch (error) {
      console.error('Error al cargar contenido desde Firestore:', error);
      this.errorState.set('No se pudo conectar con el catálogo de proyectos.');
      this.data.set(this.emptyPayload);
    } finally {
      if (minDurationMs > 0) {
        await this.ensureMinimumDelay(start, minDurationMs);
      }
      this.loadingState.set(false);
      this.loadedState.set(true);
    }
  }

  private async ensureMinimumDelay(startTime: number, minDurationMs: number): Promise<void> {
    const elapsed = Date.now() - startTime;
    if (elapsed < minDurationMs) {
      await new Promise(resolve => setTimeout(resolve, minDurationMs - elapsed));
    }
  }
}
