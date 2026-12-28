export const CRUMPLE_HOLD_MS = 650;
export const CRUMPLE_CLOSE_FOLD = 0.8;

export function isCrumpleComplete(elapsed: number, displacement: number, paperShortSide: number, folded: boolean): boolean {
  return folded && elapsed >= CRUMPLE_HOLD_MS && displacement >= Math.max(32, paperShortSide * 0.14);
}
