import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';

const output = 'dist/Portfolio';
const browser = join(output, 'browser');
const { routes } = JSON.parse(await readFile(join(output, 'prerendered-routes.json'), 'utf8'));
const projectRoutes = Object.keys(routes)
  .filter(route => /^\/projects\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(route))
  .sort();

async function readPage(file, inspect) {
  const { window } = new JSDOM(await readFile(file, 'utf8'));
  try {
    return await inspect(window.document);
  } finally {
    window.close();
  }
}

function canonical(document) {
  const links = document.querySelectorAll('link[rel="canonical"]');
  assert.equal(links.length, 1, 'Each indexed page must declare exactly one canonical URL');
  return new URL(links[0].href);
}

function markdownText(value) {
  assert.ok(typeof value === 'string' && value.trim(), 'Expected nonempty public text');
  return value.trim().replace(/\s+/g, ' ')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\`*_\[\]]/g, '\\$&');
}

function markdownLink(label, url) {
  const target = new URL(url);
  assert.equal(target.protocol, 'https:');
  assert.ok(!target.username && !target.password && !target.search && !target.hash,
    'Expected a clean public URL');
  const href = target.href.replace(/\(/g, '%28').replace(/\)/g, '%29');
  return `- [${markdownText(label)}](${href})`;
}

assert.ok(Object.hasOwn(routes, '/'), 'The homepage must be prerendered');
const { url: home, person } = await readPage(join(browser, 'index.html'), document => {
  const projectLinks = [...document.querySelectorAll('app-project-gallery a[href^="/projects/"]')]
    .map(link => link.getAttribute('href'));
  assert.deepEqual([...new Set(projectLinks)].sort(), projectRoutes.map(route => `${route}/`),
    'Homepage project links must match the prerendered catalog');

  const url = canonical(document);
  assert.equal(url.href, `${url.origin}/`, 'Expected the homepage canonical at the site root');
  assert.equal(url.protocol, 'https:');
  // Read the verified profile already published by Angular in the static homepage.
  const profile = [...document.head.querySelectorAll('script[type="application/ld+json"]')]
    .map(script => JSON.parse(script.textContent))
    .find(entry => entry['@type'] === 'ProfilePage');
  assert.equal(profile?.url, url.href, 'Expected public profile JSON-LD for the homepage');
  assert.equal(profile.mainEntity?.['@type'], 'Person');
  return { url, person: profile.mainEntity };
});

const locations = [home.href];
const projectLinks = [];
for (const route of projectRoutes) {
  const directory = join(browser, route.slice(1));
  const { url, title } = await readPage(join(directory, 'index.html'), async document => {
    const url = canonical(document);
    const title = document.querySelector('article.project-detail h1')?.textContent.trim();
    const description = document.querySelector('meta[name="description"]')?.content;
    const openGraph = name => document.querySelector(`meta[property="og:${name}"]`)?.content;
    assert.equal(url.href, new URL(`${route}/`, home).href);
    assert.equal(openGraph('url'), url.href);
    assert.ok(title, `Missing project HTML for ${route}`);
    assert.ok(description && openGraph('description') === description, `Missing description for ${route}`);
    assert.equal(openGraph('title'), document.title);
    const shareImage = new URL(openGraph('image'));
    assert.ok(['http:', 'https:'].includes(shareImage.protocol), `Invalid social image for ${route}`);

    // Social crawlers need a fetchable image URL even when the CMS stores an inline cover.
    if (shareImage.href === new URL('social-preview.jpg', url).href) {
      const image = document.querySelector('.project-hero__image[src^="data:image/"]')
        ?? document.querySelector('.project-footage__photo[src^="data:image/"]');
      const data = image?.getAttribute('src').match(/^data:image\/[\w.+-]+;base64,([\s\S]+)$/)?.[1];
      assert.ok(data, `Missing inline preview image for ${route}`);
      await sharp(Buffer.from(data, 'base64'))
        .resize(1200, 630, { fit: 'inside', withoutEnlargement: true })
        .jpeg()
        .toFile(join(directory, 'social-preview.jpg'));
    }

    return { url, title };
  });
  locations.push(url.href);
  projectLinks.push(markdownLink(title, url));
}

await readPage(join(browser, '404.html'), document => {
  assert.equal(document.querySelector('meta[name="robots"]')?.content, 'noindex');
  assert.ok(document.querySelector('main h1')?.textContent.trim());
  assert.equal(document.querySelector('link[rel="canonical"], script'), null);
});

// Canonicals are HTTPS URLs restricted to the site's root and validated slug paths.
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...locations.map(location => `  <url><loc>${location}</loc></url>`),
  '</urlset>',
  ''
].join('\n');

// Include the official GitHub profile, which is accessible without signing in.
const githubUrl = person.sameAs.find(url => new URL(url).origin === 'https://github.com');
const llms = [
  `# ${markdownText(person.name)} (${markdownText(person.alternateName)})`,
  '',
  `> ${markdownText(person.jobTitle)}. «${markdownText(person.description)}»`,
  '',
  '## Proyectos públicos',
  '',
  ...projectLinks,
  '',
  '## Enlaces oficiales',
  '',
  markdownLink('Portafolio', home),
  markdownLink('GitHub', githubUrl),
  markdownLink(person.affiliation.name, person.affiliation.url),
  ''
].join('\n');

await writeFile(join(browser, 'sitemap.xml'), sitemap);
await writeFile(join(browser, 'llms.txt'), llms);
console.log(`Generated sitemap.xml and llms.txt for ${locations.length} canonical URLs (${projectRoutes.length} projects).`);
