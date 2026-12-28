import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, input, output, viewChild } from '@angular/core';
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
  readonly src = input.required<string>();
  readonly alt = input.required<string>();
  readonly dismissed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton');
  private backdropPress = false;

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.focusClose();
    });
  }

  protected dismiss(): void {
    this.dialog().nativeElement.close();
    this.dismissed.emit();
  }

  protected cancel(event: Event): void {
    event.preventDefault();
    this.dismiss();
  }

  protected onBackdropPress(event: PointerEvent): void {
    this.backdropPress = event.target === event.currentTarget;
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (this.backdropPress && event.target === event.currentTarget) this.dismiss();
    this.backdropPress = false;
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const dialog = this.dialog().nativeElement;
    const controls = dialog.querySelectorAll<HTMLButtonElement>('button:not([disabled])');
    const first = controls[0];
    const last = controls[controls.length - 1];
    const current = dialog.ownerDocument.activeElement;
    const next = event.shiftKey && current === first ? last : !event.shiftKey && current === last ? first : undefined;
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  protected restoreFocusAfterFallback(hadFocus: boolean): void {
    if (hadFocus) this.focusClose();
  }

  private focusClose(): void {
    this.closeButton().nativeElement.focus({ preventScroll: true });
  }
}
