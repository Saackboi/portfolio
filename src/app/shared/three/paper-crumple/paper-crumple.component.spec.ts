import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CRUMPLE_HOLD_MS } from './crumple-gesture';
import { PaperCrumpleComponent } from './paper-crumple.component';

describe('PaperCrumpleComponent release gestures', () => {
  let fixture: ComponentFixture<PaperCrumpleComponent>;
  let button: HTMLButtonElement;
  let sheet: HTMLElement;
  let discarded: ReturnType<typeof vi.fn<() => void>>;
  let time: number;

  beforeEach(() => {
    time = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => time);
    // Test the DOM gesture handlers without starting the browser-only renderer.
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    fixture = TestBed.createComponent(PaperCrumpleComponent);
    fixture.componentRef.setInput('image', document.createElement('img'));
    discarded = vi.fn();
    fixture.componentInstance.discarded.subscribe(discarded);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const viewport = element.querySelector<HTMLElement>('.paper-canvas')!;
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 800));
    sheet = element.querySelector<HTMLElement>('.paper-sheet')!;
    Object.defineProperties(sheet, {
      clientWidth: { value: 600 }, clientHeight: { value: 400 }
    });
    button = element.querySelector('button')!;
    let capture: number | undefined;
    button.setPointerCapture = id => { capture = id; };
    button.hasPointerCapture = id => capture === id;
    button.releasePointerCapture = () => { capture = undefined; };
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
  });

  function pointer(type: string, x: number): void {
    button.dispatchEvent(new PointerEvent(type, { pointerId: 1, isPrimary: true, clientX: x, clientY: 400 }));
  }

  function key(type: string, value: string): void {
    button.dispatchEvent(new KeyboardEvent(type, { key: value }));
  }

  it('holds outside the safe zone and restores when released inside after a long drag', () => {
    pointer('pointerdown', 500);
    time = CRUMPLE_HOLD_MS;
    pointer('pointermove', 20);
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(discarded).not.toHaveBeenCalled();

    pointer('pointerup', 390);
    fixture.detectChanges();
    expect(sheet.style.transform).toBe('translate(0px, 0px)');
    expect(discarded).not.toHaveBeenCalled();
  });

  it('dismisses once on release outside, using the pointerup position', () => {
    pointer('pointerdown', 500);
    pointer('pointermove', 390);
    expect(discarded).not.toHaveBeenCalled();
    pointer('pointerup', 20);
    pointer('lostpointercapture', 20);
    expect(discarded).toHaveBeenCalledTimes(1);
  });

  it.each(['pointercancel', 'lostpointercapture', 'blur'])('restores on %s outside the safe zone', type => {
    pointer('pointerdown', 500);
    pointer('pointermove', 20);
    if (type === 'blur') button.dispatchEvent(new FocusEvent('blur'));
    else pointer(type, 20);
    pointer('pointerup', 20);
    fixture.detectChanges();
    expect(sheet.style.transform).toBe('translate(0px, 0px)');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(discarded).not.toHaveBeenCalled();
  });

  it('dismisses a deliberate keyboard gesture only when the grip key is released', () => {
    key('keydown', 'Enter');
    time = CRUMPLE_HOLD_MS;
    key('keydown', 'ArrowLeft');
    key('keydown', 'ArrowLeft');
    key('keyup', 'ArrowLeft');
    expect(discarded).not.toHaveBeenCalled();
    key('keyup', 'Enter');
    expect(discarded).toHaveBeenCalledTimes(1);
  });
});
