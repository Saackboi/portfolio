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

assert.ok(Object.hasOwn(routes, '/'), 'The homepage must be prerendered');
const home = await readPage(join(browser, 'index.html'), document => {
  const projectLinks = [...document.querySelectorAll('app-project-gallery a[href^="/projects/"]')]
    .map(link => link.getAttribute('href'));
  assert.deepEqual([...new Set(projectLinks)].sort(), projectRoutes.map(route => `${route}/`),
    'Homepage project links must match the prerendered catalog');

  const url = canonical(document);
  assert.equal(url.href, `${url.origin}/`, 'Expected the homepage canonical at the site root');
  assert.equal(url.protocol, 'https:');
  return url;
});

const locations = [home.href];
for (const route of projectRoutes) {
  const directory = join(browser, route.slice(1));
  const url = await readPage(join(directory, 'index.html'), async document => {
    const url = canonical(document);
    const description = document.querySelector('meta[name="description"]')?.content;
    const openGraph = name => document.querySelector(`meta[property="og:${name}"]`)?.content;
    assert.equal(url.href, new URL(`${route}/`, home).href);
    assert.equal(openGraph('url'), url.href);
    assert.ok(document.querySelector('article.project-detail h1')?.textContent.trim(),
      `Missing project HTML for ${route}`);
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

    return url;
  });
  locations.push(url.href);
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
await writeFile(join(browser, 'sitemap.xml'), sitemap);
console.log(`Generated sitemap with ${locations.length} canonical URLs (${projectRoutes.length} projects).`);
