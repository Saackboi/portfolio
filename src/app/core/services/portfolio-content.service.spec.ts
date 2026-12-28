import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PortfolioPayload } from '../models/portfolio-content.model';
import { PortfolioContentService } from './portfolio-content.service';

const PORTFOLIO_CONTENT_KEY = makeStateKey<PortfolioPayload>('portfolio-content');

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
  });

  it('hydrates immediately from TransferState on the browser and preserves content if background refresh fails', async () => {
    const transferState = new TransferState();
    transferState.set(PORTFOLIO_CONTENT_KEY, HYDRATED_PAYLOAD);

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: transferState }
      ]
    });

    const service = TestBed.inject(PortfolioContentService);

    expect(service.loading()).toBe(false);
    expect(service.projects()).toEqual(HYDRATED_PAYLOAD.projects);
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

  it('filters hidden/draft documents and strips non-public fields during sanitization', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: 'server' }]
    });

    const service = TestBed.inject(PortfolioContentService) as unknown as {
      isHiddenDocument: (raw: Record<string, unknown>) => boolean;
      sanitizeProject: (raw: Record<string, unknown>) => Record<string, unknown>;
      buildTransferPayload: (payload: PortfolioPayload) => PortfolioPayload;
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

    const transferPayload = service.buildTransferPayload({
      techStack: HYDRATED_PAYLOAD.techStack,
      projects: [
        {
          ...HYDRATED_PAYLOAD.projects[0],
          image: 'data:image/webp;base64,AAA',
          heroImage: 'data:image/webp;base64,AAA',
          archImage: 'data:image/webp;base64,BBB',
          gallery: [{ src: 'data:image/webp;base64,CCC', caption: 'Shot 1' }]
        }
      ]
    });

    expect(transferPayload.projects[0].image).toBe('data:image/webp;base64,AAA');
    expect(transferPayload.projects[0].heroImage).toBeUndefined();
    expect(transferPayload.projects[0].archImage).toBe('');
    expect(transferPayload.projects[0].gallery?.[0]).toEqual({ src: '', caption: 'Shot 1' });
  });
});
