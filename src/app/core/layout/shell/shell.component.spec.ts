import { describe, it, expect, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { PortfolioContentService } from '../../services/portfolio-content.service';
import { ShellComponent } from './shell.component';

describe('ShellComponent', () => {
  it('renders top-nav and main outlet immediately while CMS content is still loading', async () => {
    const loadingSignal = signal(true);
    const mockPortfolioContent = {
      loading: loadingSignal.asReadonly(),
      projects: signal([]).asReadonly(),
      techStack: signal([]).asReadonly(),
      error: signal<string | null>(null).asReadonly(),
      load: vi.fn().mockResolvedValue(undefined)
    };

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        { provide: PortfolioContentService, useValue: mockPortfolioContent }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-top-nav')).toBeTruthy();
    expect(el.querySelector('main router-outlet')).toBeTruthy();
    expect(el.querySelector('app-loading-sketch')).toBeNull();
    expect(mockPortfolioContent.load).toHaveBeenCalledWith(0);
  });
});
