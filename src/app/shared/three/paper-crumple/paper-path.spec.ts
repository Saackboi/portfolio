import { describe, expect, it } from 'vitest';
import { createPaperMesh, samplePaperFold } from './paper-path';

describe('PaperCrumple', () => {
  it('deforms the sheet deterministically in three dimensions and restores its exact flat geometry', () => {
    const paper = createPaperMesh(2 / 3);
    const samePaper = createPaperMesh(2 / 3);
    const folded = paper.rest.slice();
    const repeated = samePaper.rest.slice();
    samplePaperFold(paper.frames, 0.85, folded);
    samplePaperFold(samePaper.frames, 0.85, repeated);

    expect(folded).toEqual(repeated);
    expect(folded.every(Number.isFinite)).toBe(true);
    expect(folded.some((coordinate, i) => i % 3 === 2 && Math.abs(coordinate) > 0.01)).toBe(true);
    expect(Math.max(...folded.filter((_, i) => i % 3 === 0))).toBeLessThan(0.4);

    samplePaperFold(paper.frames, 0, folded);
    expect(folded).toEqual(paper.rest);
  });
});
