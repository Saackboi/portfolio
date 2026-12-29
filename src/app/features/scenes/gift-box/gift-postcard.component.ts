import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { PaperCrumpleComponent } from '../../../shared/three/paper-crumple/paper-crumple.component';

@Component({
  selector: 'app-gift-postcard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PaperCrumpleComponent],
  templateUrl: './gift-postcard.component.html',
  styleUrl: './gift-postcard.component.css'
})
export class GiftPostcardComponent {
  readonly image = input.required<HTMLImageElement>();
  readonly dismissed = output<void>();

  protected readonly closing = signal(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly paper = viewChild.required(PaperCrumpleComponent);
  private exitTimeout?: number;

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.paper().focus();
    });
    inject(DestroyRef).onDestroy(() => window.clearTimeout(this.exitTimeout));
  }

  protected dismiss(): void {
    if (this.closing()) return;
    this.closing.set(true);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) this.finish();
    else this.exitTimeout = window.setTimeout(() => this.finish(), 300);
  }

  protected cancel(event: Event): void {
    event.preventDefault();
    this.dismiss();
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    this.paper().focus();
  }

  protected onAnimationEnd(event: AnimationEvent): void {
    if (event.target === this.dialog().nativeElement && event.animationName.endsWith('postcard-exit')) this.finish();
  }

  private finish(): void {
    window.clearTimeout(this.exitTimeout);
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) return;
    dialog.close();
    this.dismissed.emit();
  }
}
