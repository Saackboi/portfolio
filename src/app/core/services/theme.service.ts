import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly storageKey = 'theme';

  readonly isDark = signal<boolean>(true);

  init(): void {
    const stored = this.readStoredTheme();
    if (stored) {
      this.applyTheme(stored === 'dark');
      return;
    }
    this.applyTheme(true);
  }

  // Matches the template behavior: toggles the "dark" class on <html>.
  toggle(): void {
    const isDark = !this.document.documentElement.classList.contains('dark');
    this.applyTheme(isDark);
  }

  private applyTheme(isDark: boolean): void {
    this.isDark.set(isDark);
    this.document.documentElement.classList.toggle('dark', isDark);
    this.document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    this.storeTheme(isDark ? 'dark' : 'light');
  }

  private readStoredTheme(): 'dark' | 'light' | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }
    try {
      const stored = this.document.defaultView?.localStorage?.getItem(this.storageKey);
      if (stored === 'dark' || stored === 'light') {
        return stored;
      }
    } catch {
      return null;
    }

    return null;
  }

  private storeTheme(value: 'dark' | 'light'): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      this.document.defaultView?.localStorage?.setItem(this.storageKey, value);
    } catch {
      return;
    }
  }
}
