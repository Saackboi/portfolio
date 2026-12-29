import { ProjectCard } from './portfolio-content.model';

const PROJECT_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function getProjectPrerenderParams(projects: readonly ProjectCard[]): { slug: string }[] {
  const slugs = new Set<string>();
  for (const { slug } of projects) {
    if (!slug || !PROJECT_SLUG.test(slug)) {
      throw new Error('Every public project must have a lowercase, URL-safe slug.');
    }
    if (slugs.has(slug)) {
      throw new Error(`Duplicate public project slug: ${slug}`);
    }
    slugs.add(slug);
  }
  return Array.from(slugs, slug => ({ slug }));
}

export function projectPath(slug: string): string {
  return `/projects/${slug}/`;
}
