interface Point {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

export function shouldDismissPaperDrop(
  start: Point,
  end: Point,
  viewport: Size & { left: number; top: number },
  paper: Size
): boolean {
  const minimumTravel = Math.max(24, Math.min(paper.width, paper.height) * 0.08);
  if (Math.hypot(end.x - start.x, end.y - start.y) < minimumTravel) return false;

  const insetX = Math.min(viewport.width * 0.16, paper.width * 0.2);
  const insetY = Math.min(viewport.height * 0.16, paper.height * 0.2);
  const x = end.x - viewport.left;
  const y = end.y - viewport.top;
  return x < insetX || x > viewport.width - insetX || y < insetY || y > viewport.height - insetY;
}
