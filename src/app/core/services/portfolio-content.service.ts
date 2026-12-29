import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  Injectable,
  InjectionToken,
  PLATFORM_ID,
  TransferState,
  computed,
  inject,
  makeStateKey,
  signal
} from '@angular/core';
import { FirebaseApp, initializeApp } from 'firebase/app';
import { Firestore, collection, getDocs, getFirestore, orderBy, query } from 'firebase/firestore/lite';

import { environment } from '../../../environments/environment';
import {
  BadgeTone,
  PortfolioPayload,
  ProjectCard,
  ProjectTilt,
  TapeTone,
  TechCategory,
  TechTone
} from '../models/portfolio-content.model';

type TransferredPortfolioState = {
  payload: PortfolioPayload;
  error: string | null;
};

const PORTFOLIO_CONTENT_KEY = makeStateKey<TransferredPortfolioState>('portfolio-content');
const SSR_DOM_IMAGE_MARKER = '__SSR_DOM__';

export const PRERENDER_STRICT_POLICY = new InjectionToken<boolean>('PRERENDER_STRICT_POLICY', {
  providedIn: 'root',
  factory: () => {
    const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
    return Boolean(environment.production) || proc?.env?.['REQUIRE_PRERENDER_CONTENT'] === 'true';
  }
});

@Injectable({ providedIn: 'root' })
export class PortfolioContentService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly transferState = inject(TransferState);
  private readonly document = inject(DOCUMENT);
  private readonly strictPrerenderPolicy = inject(PRERENDER_STRICT_POLICY);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly hasFirebaseConfig = Boolean(
    environment.firebase?.projectId && environment.firebase?.apiKey
  );

  private app: FirebaseApp | null = null;
  private db: Firestore | null = null;
  private readonly emptyPayload: PortfolioPayload = { projects: [], techStack: [] };

  private readonly data = signal<PortfolioPayload>(this.emptyPayload);
  private readonly prerenderedProjectSlugs = signal<ReadonlySet<string> | null>(null);
  private readonly loadingState = signal(true);
  private readonly loadedState = signal(false);
  private readonly errorState = signal<string | null>(null);
  private hydratedFromTransferState = false;
  private loadPromise: Promise<void> | null = null;

  readonly projects = computed(() => this.data().projects);
  readonly indexableProjectSlugs = computed(() => this.prerenderedProjectSlugs() ?? new Set(
    this.projects().flatMap(({ slug }) => slug ? [slug] : [])
  ));
  readonly techStack = computed(() => this.data().techStack);
  readonly loading = computed(() => this.loadingState());
  readonly error = computed(() => this.errorState());

  constructor() {
    if (this.isBrowser && this.transferState.hasKey(PORTFOLIO_CONTENT_KEY)) {
      const transferred = this.transferState.get(PORTFOLIO_CONTENT_KEY, {
        payload: this.emptyPayload,
        error: null
      });
      this.transferState.remove(PORTFOLIO_CONTENT_KEY);
      this.prerenderedProjectSlugs.set(new Set(
        transferred.payload.projects.flatMap(({ slug }) => slug ? [slug] : [])
      ));
      this.data.set(this.restoreDomInlineImages(transferred.payload));
      this.errorState.set(transferred.error);
      this.loadingState.set(false);
      this.hydratedFromTransferState = true;
    }
  }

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

  private getFirestoreDb(): Firestore | null {
    if (!this.hasFirebaseConfig) {
      return null;
    }
    if (!this.db) {
      this.app = initializeApp(environment.firebase);
      this.db = getFirestore(this.app);
    }
    return this.db;
  }

  private async executeLoad(minDurationMs: number): Promise<void> {
    const preserveHydratedContent = this.hydratedFromTransferState;
    if (!preserveHydratedContent) {
      this.loadingState.set(true);
    }
    this.errorState.set(null);
    const start = Date.now();

    try {
      const db = this.getFirestoreDb();
      if (!db) {
        if (!this.isBrowser && this.strictPrerenderPolicy) {
          throw new Error(
            'Firebase configuration is required for static prerendering in release/production builds.'
          );
        }

        if (!preserveHydratedContent) {
          console.warn('Firebase configuration is missing; skipping Firestore fetch.');
          this.data.set(this.emptyPayload);
        }

        if (!this.isBrowser) {
          this.transferState.set(PORTFOLIO_CONTENT_KEY, {
            payload: this.emptyPayload,
            error: null
          });
        }
        return;
      }

      const projectsQuery = query(collection(db, 'projects'), orderBy('order', 'asc'));
      const techQuery = query(collection(db, 'techStack'), orderBy('order', 'asc'));

      const [projectsSnap, techSnap] = await Promise.all([
        getDocs(projectsQuery),
        getDocs(techQuery)
      ]);

      const projects = projectsSnap.docs
        .map(doc => doc.data() as Record<string, unknown>)
        .filter(raw => !this.isHiddenDocument(raw))
        .map(raw => this.sanitizeProject(raw));

      const techStack = techSnap.docs
        .map(doc => doc.data() as Record<string, unknown>)
        .filter(raw => !this.isHiddenDocument(raw))
        .map(raw => this.sanitizeTechCategory(raw));

      if (!this.isBrowser && (projects.length === 0 || techStack.length === 0)) {
        throw new Error(
          `Firestore returned an incomplete public catalog during prerender (projects=${projects.length}, techStack=${techStack.length}). Aborting build to prevent publishing empty static HTML.`
        );
      }

      const payload: PortfolioPayload = {
        projects: projects.length > 0 ? projects : this.emptyPayload.projects,
        techStack: techStack.length > 0 ? techStack : this.emptyPayload.techStack
      };

      this.data.set(payload);

      if (!this.isBrowser) {
        this.transferState.set(PORTFOLIO_CONTENT_KEY, {
          payload: this.buildTransferPayload(payload),
          error: null
        });
      }
    } catch (error) {
      if (!this.isBrowser) {
        console.error('Error crítico al prerenderizar contenido desde Firestore:', error);
        throw error;
      }

      if (preserveHydratedContent) {
        console.warn('No se pudo refrescar contenido en segundo plano desde Firestore:', error);
      } else {
        console.error('Error al cargar contenido desde Firestore:', error);
        this.errorState.set('No se pudo conectar con el catálogo de proyectos.');
        this.data.set(this.emptyPayload);
      }
    } finally {
      if (minDurationMs > 0 && !preserveHydratedContent && this.isBrowser) {
        await this.ensureMinimumDelay(start, minDurationMs);
      }
      this.loadingState.set(false);
      this.loadedState.set(true);
    }
  }

  private isHiddenDocument(raw: Record<string, unknown>): boolean {
    return raw['published'] === false || raw['draft'] === true || raw['private'] === true;
  }

  private sanitizeProject(raw: Record<string, unknown>): ProjectCard {
    const toWebp = (url?: unknown): string => {
      if (typeof url !== 'string' || !url) return '';
      if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
        return url;
      }
      return url.replace(/\.(png|jpg|jpeg|jfif)$/i, '.webp');
    };

    const image = toWebp(raw['image']);
    const heroImage = toWebp(raw['heroImage']);
    const archImage = toWebp(raw['archImage']);
    const rawGallery = Array.isArray(raw['gallery']) ? raw['gallery'] : [];
    const gallery = rawGallery
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(item => ({
        src: toWebp(item['src']),
        caption: typeof item['caption'] === 'string' ? item['caption'] : ''
      }));

    const rawChallenges = Array.isArray(raw['technicalChallenges']) ? raw['technicalChallenges'] : [];
    const technicalChallenges = rawChallenges
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(item => ({
        title: typeof item['title'] === 'string' ? item['title'] : '',
        ...(typeof item['description'] === 'string' ? { description: item['description'] } : {})
      }));

    const rawStack = Array.isArray(raw['techStackDetail']) ? raw['techStackDetail'] : [];
    const techStackDetail = rawStack.filter((item): item is string => typeof item === 'string');

    return {
      ...(typeof raw['order'] === 'number' ? { order: raw['order'] } : {}),
      title: typeof raw['title'] === 'string' ? raw['title'] : '',
      ...(typeof raw['subtitle'] === 'string' ? { subtitle: raw['subtitle'] } : {}),
      ...(typeof raw['tagline'] === 'string' ? { tagline: raw['tagline'] } : {}),
      description: typeof raw['description'] === 'string' ? raw['description'] : '',
      year: typeof raw['year'] === 'string' ? raw['year'] : '',
      code: typeof raw['code'] === 'string' ? raw['code'] : '',
      image,
      ...(heroImage ? { heroImage } : {}),
      tapeTone: (raw['tapeTone'] as TapeTone) ?? 'yellow',
      tilt: (raw['tilt'] as ProjectTilt) ?? 'neutral',
      ...(typeof raw['slug'] === 'string' ? { slug: raw['slug'] } : {}),
      ...(typeof raw['longDescription'] === 'string' ? { longDescription: raw['longDescription'] } : {}),
      ...(technicalChallenges.length > 0 ? { technicalChallenges } : {}),
      ...(techStackDetail.length > 0 ? { techStackDetail } : {}),
      ...(typeof raw['demoUrl'] === 'string' ? { demoUrl: raw['demoUrl'] } : {}),
      ...(typeof raw['repoUrl'] === 'string' ? { repoUrl: raw['repoUrl'] } : {}),
      ...(gallery.length > 0 ? { gallery } : {}),
      ...(archImage ? { archImage } : {})
    };
  }

  private sanitizeTechCategory(raw: Record<string, unknown>): TechCategory {
    const badges = Array.isArray(raw['badges'])
      ? raw['badges'].filter((item): item is string => typeof item === 'string')
      : [];
    const badgeTones = Array.isArray(raw['badgeTones'])
      ? (raw['badgeTones'].filter((item): item is string => typeof item === 'string') as BadgeTone[])
      : [];

    return {
      ...(typeof raw['order'] === 'number' ? { order: raw['order'] } : {}),
      title: typeof raw['title'] === 'string' ? raw['title'] : '',
      tone: (raw['tone'] as TechTone) ?? 'primary',
      badges,
      badgeTones
    };
  }

  // Keep TransferState compact: avoid duplicating inline data URIs already present in SSR DOM
  // or deferred inside closed modal views; client hydration restores DOM images and refreshes live.
  private buildTransferPayload(payload: PortfolioPayload): PortfolioPayload {
    const stripDeferredDataUri = (value?: string): string | undefined => {
      if (!value) return value;
      return value.startsWith('data:') ? '' : value;
    };

    return {
      techStack: payload.techStack,
      projects: payload.projects.map(project => ({
        ...project,
        image: project.image?.startsWith('data:') ? SSR_DOM_IMAGE_MARKER : project.image,
        heroImage: project.heroImage === project.image ? undefined : stripDeferredDataUri(project.heroImage),
        archImage: stripDeferredDataUri(project.archImage),
        gallery: project.gallery?.map(shot => ({
          ...shot,
          src: stripDeferredDataUri(shot.src) ?? ''
        }))
      }))
    };
  }

  private restoreDomInlineImages(payload: PortfolioPayload): PortfolioPayload {
    const domImages = new Map<string, string>();
    const imgElements = this.document.querySelectorAll('img[data-ssr-img]');
    imgElements.forEach(el => {
      const key = el.getAttribute('data-ssr-img');
      const src = el.getAttribute('src');
      if (key && src) {
        domImages.set(key, src);
      }
    });

    return {
      ...payload,
      projects: payload.projects.map(project => {
        const key = project.slug || project.title;
        return {
          ...project,
          image: project.image === SSR_DOM_IMAGE_MARKER ? domImages.get(key) ?? '' : project.image,
          heroImage: project.heroImage || domImages.get(`${key}:hero`),
          archImage: project.archImage || domImages.get(`${key}:architecture`),
          gallery: project.gallery?.map((shot, index) => ({
            ...shot,
            src: shot.src || domImages.get(`${key}:gallery:${index}`) || ''
          }))
        };
      })
    };
  }

  private async ensureMinimumDelay(startTime: number, minDurationMs: number): Promise<void> {
    const elapsed = Date.now() - startTime;
    if (elapsed < minDurationMs) {
      await new Promise(resolve => setTimeout(resolve, minDurationMs - elapsed));
    }
  }
}
