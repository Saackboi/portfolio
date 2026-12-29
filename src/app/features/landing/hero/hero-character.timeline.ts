// Runtime subset of the supplied Koji Glitch timeline.json (version 1).
// Each exposure ends at the next start, or at durationMs for the last exposure.
export const HERO_CHARACTER_TIMELINE = {
  width: 1024,
  height: 1536,
  durationMs: 6080,
  exposures: [
    { file: 'cel_00.webp', startMs: 0 },
    { file: 'cel_01.webp', startMs: 1500 },
    { file: 'cel_02.webp', startMs: 1583 },
    { file: 'cel_03.webp', startMs: 1666 },
    { file: 'cel_04.webp', startMs: 1749 },
    { file: 'cel_05.webp', startMs: 1832 },
    { file: 'cel_06.webp', startMs: 1915 },
    { file: 'cel_07.webp', startMs: 1998 },
    { file: 'cel_08.webp', startMs: 3648 },
    { file: 'cel_09.webp', startMs: 3748 },
    { file: 'cel_10.webp', startMs: 4198 },
    { file: 'cel_07.webp', startMs: 4298 },
    { file: 'cel_11.webp', startMs: 4698 },
    { file: 'cel_12.webp', startMs: 4781 },
    { file: 'cel_13.webp', startMs: 4864 },
    { file: 'cel_14.webp', startMs: 4947 },
    { file: 'cel_00.webp', startMs: 5030 },
  ]
} as const satisfies {
  width: number;
  height: number;
  durationMs: number;
  exposures: readonly { file: string; startMs: number }[];
};
