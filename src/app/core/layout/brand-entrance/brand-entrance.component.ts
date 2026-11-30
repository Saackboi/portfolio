import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';

@Component({
  selector: 'app-brand-entrance',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './brand-entrance.component.html',
  styleUrl: './brand-entrance.component.css'
})
export class BrandEntranceComponent {
  private readonly destroyRef = inject(DestroyRef);

  protected readonly phrase = signal('Bocetando...');

  constructor() {
    const phraseTimer = setTimeout(() => {
      this.phrase.set('Preparando escena...');
    }, 400);

    this.destroyRef.onDestroy(() => clearTimeout(phraseTimer));
  }
}
