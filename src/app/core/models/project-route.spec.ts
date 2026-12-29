import { describe, expect, it } from 'vitest';

import { ProjectCard } from './portfolio-content.model';
import { getProjectPrerenderParams, projectPath } from './project-route';

const project: ProjectCard = {
  slug: 'orizon-page',
  title: 'Orizon',
  description: 'Proyecto de prueba.',
  year: '2026',
  code: 'PRJ-01',
  image: '',
  tapeTone: 'yellow',
  tilt: 'neutral'
};

describe('project routes', () => {
  it('preserves existing public slugs and uses the directory URL as canonical', () => {
    const params = getProjectPrerenderParams([project, { ...project, slug: 'cel-utp' }]);

    expect(params).toEqual([{ slug: 'orizon-page' }, { slug: 'cel-utp' }]);
    expect(params.map(({ slug }) => projectPath(slug))).toEqual([
      '/projects/orizon-page/', '/projects/cel-utp/'
    ]);
    expect(getProjectPrerenderParams([])).toEqual([]);
  });

  it('rejects any catalog that would publish ambiguous or unsafe URLs', () => {
    expect(() => getProjectPrerenderParams([project, { ...project }])).toThrow(/duplicate/i);
    for (const slug of [undefined, '', '../private', 'A/B', 'bad%20slug', 'bad-slug\n']) {
      expect(() => getProjectPrerenderParams([{ ...project, slug }])).toThrow(/URL-safe slug/i);
    }
  });
});
