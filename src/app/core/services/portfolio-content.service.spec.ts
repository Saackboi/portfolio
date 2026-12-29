import { DOCUMENT } from '@angular/common';
import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PortfolioPayload, ProjectCard } from '../models/portfolio-content.model';
import { getProjectPrerenderParams } from '../models/project-route';
import { PRERENDER_STRICT_POLICY, PortfolioContentService } from './portfolio-content.service';

type TransferredPortfolioState = {
  payload: PortfolioPayload;
  error: string | null;
};

const PORTFOLIO_CONTENT_KEY = makeStateKey<TransferredPortfolioState>('portfolio-content');

const HYDRATED_PAYLOAD: PortfolioPayload = {
  projects: [
    {
      order: 1,
      title: 'ORIZON',
      description: 'Plataforma web colaborativa',
      year: '2026',
      code: 'PRJ-01',
      image: '/assets/projects/orizon.webp',
      tapeTone: 'yellow',
      tilt: 'neutral',
      slug: 'orizon-page'
    }
  ],
  techStack: [
    {
      order: 1,
      title: 'Frameworks',
      tone: 'primary',
      badges: ['Angular', '.NET'],
      badgeTones: ['primary', 'secondary']
    }
  ]
};

describe('PortfolioContentService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.querySelectorAll('img[data-ssr-img]').forEach(el => el.remove());
  });

  it('hydrates immediately from TransferState on the browser and preserves content if background refresh fails', async () => {
    const transferState = new TransferState();
    transferState.set(PORTFOLIO_CONTENT_KEY, { payload: HYDRATED_PAYLOAD, error: null });

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: transferState }
      ]
    });

    const service = TestBed.inject(PortfolioContentService);

    expect(service.loading()).toBe(false);
    expect(service.projects()).toEqual(HYDRATED_PAYLOAD.projects);
    expect([...service.indexableProjectSlugs()]).toEqual(['orizon-page']);
    expect(service.techStack()).toEqual(HYDRATED_PAYLOAD.techStack);
    expect(transferState.hasKey(PORTFOLIO_CONTENT_KEY)).toBe(false);

    vi.spyOn(service as unknown as { getFirestoreDb: () => null }, 'getFirestoreDb').mockImplementation(() => {
      throw new Error('Network unavailable');
    });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await service.load(0);

    expect(service.loading()).toBe(false);
    expect(service.error()).toBeNull();
    expect(service.projects()).toEqual(HYDRATED_PAYLOAD.projects);
    expect(warnSpy).toHaveBeenCalled();
  });

  it('deduplicates inline data URIs in TransferState and restores them from SSR DOM before hydration', () => {
    const domImg = document.createElement('img');
    domImg.setAttribute('data-ssr-img', 'orizon-page');
    domImg.setAttribute('src', 'data:image/webp;base64,INLINE_IMG');
    document.body.appendChild(domImg);
    for (const [key, value] of [['architecture', 'ARCH_IMG'], ['gallery:0', 'GAL_IMG']]) {
      const detailImage = document.createElement('img');
      detailImage.setAttribute('data-ssr-img', `orizon-page:${key}`);
      detailImage.setAttribute('src', `data:image/webp;base64,${value}`);
      document.body.appendChild(detailImage);
    }

    const serverTransferState = new TransferState();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: TransferState, useValue: serverTransferState }
      ]
    });

    const serverService = TestBed.inject(PortfolioContentService) as unknown as {
      buildTransferPayload: (payload: PortfolioPayload) => PortfolioPayload;
    };

    const compactPayload = serverService.buildTransferPayload({
      techStack: HYDRATED_PAYLOAD.techStack,
      projects: [
        {
          ...HYDRATED_PAYLOAD.projects[0],
          image: 'data:image/webp;base64,INLINE_IMG',
          heroImage: 'data:image/webp;base64,INLINE_IMG',
          archImage: 'data:image/webp;base64,ARCH_IMG',
          gallery: [{ src: 'data:image/webp;base64,GAL_IMG', caption: 'Shot 1' }]
        }
      ]
    });

    expect(compactPayload.projects[0].image).toBe('__SSR_DOM__');
    expect(compactPayload.projects[0].heroImage).toBeUndefined();
    expect(compactPayload.projects[0].archImage).toBe('');
    expect(compactPayload.projects[0].gallery?.[0]).toEqual({ src: '', caption: 'Shot 1' });

    TestBed.resetTestingModule();

    const browserTransferState = new TransferState();
    browserTransferState.set(PORTFOLIO_CONTENT_KEY, { payload: compactPayload, error: null });

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: browserTransferState },
        { provide: DOCUMENT, useValue: document }
      ]
    });

    const browserService = TestBed.inject(PortfolioContentService);
    expect(browserService.projects()[0].image).toBe('data:image/webp;base64,INLINE_IMG');
    expect(browserService.projects()[0].archImage).toBe('data:image/webp;base64,ARCH_IMG');
    expect(browserService.projects()[0].gallery?.[0].src).toBe('data:image/webp;base64,GAL_IMG');
  });

  it('fails server prerender in strict release policy when Firebase config is missing or Firestore fails', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: PRERENDER_STRICT_POLICY, useValue: true }
      ]
    });

    const service = TestBed.inject(PortfolioContentService);
    vi.spyOn(service as unknown as { getFirestoreDb: () => null }, 'getFirestoreDb').mockReturnValue(null);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(service.load(0)).rejects.toThrow(/Firebase configuration is required/i);
  });

  it('transfers non-strict empty fallback state so browser hydration does not diverge to loading=true', async () => {
    const sharedTransferState = new TransferState();

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: PRERENDER_STRICT_POLICY, useValue: false },
        { provide: TransferState, useValue: sharedTransferState }
      ]
    });

    const serverService = TestBed.inject(PortfolioContentService);
    vi.spyOn(serverService as unknown as { getFirestoreDb: () => null }, 'getFirestoreDb').mockReturnValue(null);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await serverService.load(0);
    expect(serverService.loading()).toBe(false);
    expect(serverService.projects()).toEqual([]);
    expect(sharedTransferState.hasKey(PORTFOLIO_CONTENT_KEY)).toBe(true);

    TestBed.resetTestingModule();

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: sharedTransferState }
      ]
    });

    const browserService = TestBed.inject(PortfolioContentService);
    expect(browserService.loading()).toBe(false);
    expect(browserService.error()).toBeNull();
    expect(browserService.projects()).toEqual([]);
  });

  it('filters hidden/draft documents and strips non-public fields during sanitization', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: 'server' }]
    });

    const service = TestBed.inject(PortfolioContentService) as unknown as {
      isHiddenDocument: (raw: Record<string, unknown>) => boolean;
      sanitizeProject: (raw: Record<string, unknown>) => ProjectCard;
    };

    expect(service.isHiddenDocument({ title: 'Public' })).toBe(false);
    expect(service.isHiddenDocument({ title: 'Draft', draft: true })).toBe(true);
    expect(service.isHiddenDocument({ title: 'Unpublished', published: false })).toBe(true);
    expect(service.isHiddenDocument({ title: 'Private', private: true })).toBe(true);

    const sanitized = service.sanitizeProject({
      order: 1,
      title: 'Public Project',
      description: 'Public desc',
      year: '2026',
      code: 'PRJ-99',
      image: '/assets/demo.png',
      tapeTone: 'yellow',
      tilt: 'left',
      internalNotes: 'SECRET_ADMIN_NOTE',
      adminEmail: 'private@example.com'
    });

    expect(sanitized['title']).toBe('Public Project');
    expect(sanitized['image']).toBe('/assets/demo.webp');
    expect('internalNotes' in sanitized).toBe(false);
    expect('adminEmail' in sanitized).toBe(false);

    const records = [
      { slug: 'public-legacy' },
      { slug: 'explicit-public', published: true },
      { slug: 'a-draft', draft: true, published: true },
      { slug: 'a-private-project', private: true, published: true },
      { slug: 'unpublished', published: false }
    ];
    const projects = records.filter(raw => !service.isHiddenDocument(raw))
      .map(raw => service.sanitizeProject(raw));
    expect(getProjectPrerenderParams(projects)).toEqual([
      { slug: 'public-legacy' }, { slug: 'explicit-public' }
    ]);
  });
});
