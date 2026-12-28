interface Bounds {
  width: number;
  height: number;
}

interface GiftAnchor extends Bounds {
  left: number;
  top: number;
}

export interface GiftFrame {
  x: number;
  y: number;
  size: number;
}

export interface OpeningPlan extends Bounds {
  time: number;
  from: GiftFrame;
  to: GiftFrame;
}

export function planGiftOpening(viewport: Bounds, anchor: GiftAnchor, size: number, grow: number, time: number): OpeningPlan {
  const { width, height } = viewport;
  const fromSize = Math.min(size, anchor.width * 0.9, anchor.height * 0.9);
  const toSize = Math.min(Math.max(size, fromSize) * grow, width * 0.88, height * 0.85);
  return {
    width, height, time,
    from: {
      x: anchor.left + (anchor.width - fromSize) / 2,
      y: anchor.top + (anchor.height - fromSize) / 2,
      size: fromSize
    },
    to: { x: (width - toSize) / 2, y: (height - toSize) / 2, size: toSize }
  };
}

export function giftFlightFrame(plan: OpeningPlan, progress: number): GiftFrame {
  const { from, to } = plan;
  const ax = from.x + from.size / 2;
  const ay = from.y + from.size / 2;
  const bx = to.x + to.size / 2;
  const by = to.y + to.size / 2;
  const cx = ax + (bx - ax) * 0.62;
  const cy = Math.min(ay, by) - Math.min(260, plan.height * 0.22);
  const startWeight = (1 - progress) ** 2;
  const curveWeight = 2 * (1 - progress) * progress;
  const endWeight = progress ** 2;
  const x = startWeight * ax + curveWeight * cx + endWeight * bx;
  const y = startWeight * ay + curveWeight * cy + endWeight * by;
  const size = from.size + (to.size - from.size) * progress;
  return { x: x - size / 2, y: y - size / 2, size };
}
