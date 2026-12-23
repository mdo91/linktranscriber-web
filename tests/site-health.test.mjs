import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { tsImport } from 'tsx/esm/api';
import { checkSite } from '../scripts/site-health.mjs';

const { article, home, guideIndex } = await tsImport('../src/render.ts', import.meta.url);
const { parsePost } = await tsImport('../src/posts.ts', import.meta.url);
const source = 'content/guides/es/transcribe-social-video-link-iphone.md';
const post = parsePost(readFileSync(source, 'utf8'), source);
const origin = 'https://linktranscriber.com';
const guide = `/es/guides/${post.slug}/`;
const pages = {
  '/': home('en', []),
  '/es/': home('es', [post]),
  '/es/guides/': guideIndex('es', [post]),
  [guide]: article(post, [post]),
  '/robots.txt': `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`,
  '/sitemap.xml': `<urlset><url><loc>${origin}${guide}</loc><lastmod>${post.updatedAt}</lastmod></url></urlset>`,
};

function fixture(override = () => {}) {
  const waits = [];
  return {
    waits,
    sleep: async ms => { waits.push(ms); },
    request: async (url, options) => {
      assert.equal(options.redirect, 'manual');
      assert(options.signal instanceof AbortSignal);
      const { origin: host, pathname } = new URL(url);
      assert.equal(host, origin);
      assert(Object.hasOwn(pages, pathname));
      const body = pages[pathname];
      const { text = body, status = 200, headers } = override(pathname, body, waits.length) ?? {};
      return new Response(text, { status, headers: { 'content-type': 'text/html', ...headers } });
    },
  };
}

test('live check accepts the real page templates without accessing the network', async () => {
  const options = fixture();
  assert.equal(await checkSite(options), post.updatedAt);
  assert.deepEqual(options.waits, []);
});

test('a temporary HTTP error and mixed Pages revisions recover within the retry window', async t => {
  t.mock.method(console, 'warn', () => {});
  const options = fixture((path, text, attempt) => {
    if (path === '/' && !attempt) return { status: 503 };
    if (path === '/sitemap.xml' && attempt === 1) return { text: text.replace(post.updatedAt, '2001-01-01') };
  });
  assert.equal(await checkSite(options), post.updatedAt);
  assert.deepEqual(options.waits, [30_000, 90_000]);
});

test('persistent redirect, crawl block, broken link or date mismatch fails after two retries', async t => {
  t.mock.method(console, 'warn', () => {});
  for (const [route, change, error] of [
    ['/', { status: 301 }, /HTTP 301/],
    ['/es/', { text: pages['/'] }, /canonical/],
    ['/es/guides/', { text: pages['/es/guides/'].replace(`href="${guide}"`, 'rel="nofollow" $&') }, /followed link/],
    [guide, { headers: { 'x-robots-tag': 'googlebot: noindex' } }, /X-Robots-Tag/],
    [guide, { text: pages[guide].replace('index,follow', 'none') }, /robots meta/],
    ['/robots.txt', { text: pages['/robots.txt'] + 'Disallow: /es/' }, /robots.txt/],
    ['/sitemap.xml', { text: '<urlset/>' }, /missing or duplicated/],
    [guide, { text: pages[guide].replace('dateModified', 'invalid') }, /schema differs/],
    [guide, { text: pages[guide].replace(/(<time[^>]*>)[^<]*/g, '$1Outdated') }, /byline differs/],
    ['/es/guides/', { text: pages['/es/guides/'].replace(post.updatedAt, '2001-01-01') }, /directory differs/],
  ]) {
    const options = fixture(path => path === route ? change : undefined);
    await assert.rejects(checkSite(options), error);
    assert.equal(options.waits.length, 2);
  }
  const stale = fixture((_, text) => ({ text: text.replaceAll(post.updatedAt, '2001-01-01') }));
  await assert.rejects(checkSite(stale), /stale sitemap date/);
});
