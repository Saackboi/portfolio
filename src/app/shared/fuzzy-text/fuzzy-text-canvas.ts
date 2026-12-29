const CANVAS_LIMIT = 4096;

export interface FuzzyBitmap {
  image: HTMLCanvasElement;
  ratio: number;
  padding: number;
}

/** Rasterize the laid-out text, including any line breaks chosen by the browser. */
export function rasterizeText(
  host: HTMLElement, ink: HTMLElement, source: CanvasRenderingContext2D, fuzzRange: number
): FuzzyBitmap | undefined {
  const text = ink.firstChild;
  const view = host.ownerDocument.defaultView;
  if (!text?.textContent || !view || !host.offsetWidth || !host.offsetHeight) return;

  const style = view.getComputedStyle(host);
  const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const bounds = host.getBoundingClientRect();
  const scaleX = bounds.width / host.offsetWidth;
  const scaleY = bounds.height / host.offsetHeight;
  if (!scaleX || !scaleY) return;

  const range = host.ownerDocument.createRange();
  const lines: { start: number; end: number; x: number; y: number }[] = [];
  for (const word of text.textContent.matchAll(/\S+/gu)) {
    range.setStart(text, word.index);
    range.setEnd(text, word.index + word[0].length);
    const offset = word.index;
    const boxes = [...range.getClientRects()];
    // One word can be split by CSS in a narrow layout. Keep the DOM fallback in that case.
    if (boxes.length !== 1) return;
    const box = boxes[0];
    const line = lines.at(-1);
    if (line?.y === box.top) line.end = offset + word[0].length;
    else lines.push({ start: offset, end: offset + word[0].length, x: box.left, y: box.top });
  }
  if (!lines.length) return;

  const ratio = Math.min(view.devicePixelRatio || 1, 2);
  const padding = Math.ceil(fuzzRange + 6);
  const { canvas } = source;
  const width = Math.ceil((host.offsetWidth + padding * 2) * ratio);
  const height = Math.ceil((host.offsetHeight + padding * 2) * ratio);
  if (width > CANVAS_LIMIT || height > CANVAS_LIMIT) return;

  canvas.width = width;
  canvas.height = height;
  source.scale(ratio, ratio);
  source.font = font;
  source.textBaseline = 'alphabetic';
  source.fillStyle = style.color;
  if ('letterSpacing' in source) source.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
  else if (parseFloat(style.letterSpacing)) return;

  const baseline = source.measureText(text.textContent).fontBoundingBoxAscent;
  if (!Number.isFinite(baseline)) return;
  for (const line of lines) {
    const content = text.textContent.slice(line.start, line.end);
    const x = (line.x - bounds.left) / scaleX + padding;
    const y = (line.y - bounds.top) / scaleY + padding + baseline;
    source.fillText(content, x, y);
  }
  return { image: canvas, ratio, padding };
}

/** Draw only the ink, shifting horizontal strips like the React Bits Fuzzy Text effect. */
export function drawFuzzyFrame(
  context: CanvasRenderingContext2D, bitmap: FuzzyBitmap, shift: number, slice: number, opacity: number
): void {
  const { image, ratio } = bitmap;
  const { width, height } = image;
  context.clearRect(0, 0, width, height);
  context.globalAlpha = opacity;
  if (shift <= 0) {
    context.drawImage(image, 0, 0);
    return;
  }
  const step = Math.max(1, Math.round(slice * ratio));
  for (let row = 0; row < height; row += step) {
    const size = Math.min(step, height - row);
    const offset = Math.round((Math.random() * 2 - 1) * shift * ratio);
    context.drawImage(image, 0, row, width, size, offset, row, width, size);
  }
}
