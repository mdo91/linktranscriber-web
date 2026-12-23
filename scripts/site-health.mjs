import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import { parse } from 'yaml';

const origin = 'https://linktranscriber.com';
const slug = 'transcribe-social-video-link-iphone';
const guide = `/es/guides/${slug}/`;
const source = readFileSync(new URL(`../content/guides/es/${slug}.md`, import.meta.url), 'utf8');
const { updatedAt } = parse(source.split(/^---\r?$/m)[1]);
const paths = ['/', '/es/', '/es/guides/', guide];
const blocked = /\b(?:noindex|nofollow|none)\b/i;

async function read(path, request) {
  try {
    const response = await request(origin + path, {
      redirect: 'manual', signal: AbortSignal.timeout(15_000), cache: 'no-cache',
    });
    assert(response.status === 200, `HTTP ${response.status}`);
    if (paths.includes(path)) {
      assert(/^text\/html\b/i.test(response.headers.get('content-type')), 'Expected HTML');
      assert(!blocked.test(response.headers.get('x-robots-tag')), 'Blocked by X-Robots-Tag');
    }
    return await response.text();
  } catch (error) {
    throw new Error(`${path} ${error.message}`, { cause: error });
  }
}

function page(path, html, target) {
  const $ = load(html);
  assert($('title').text().includes('Damas') && $('main h1').text().trim(), `${path} missing page content`);
  const canonical = $('link[rel="canonical"]');
  assert(canonical.length === 1 && canonical.attr('href') === origin + path, `${path} incorrect canonical`);
  $('meta[name="robots"], meta[name="googlebot"]').each((_, meta) => {
    assert(!blocked.test($(meta).attr('content')), `${path} blocked by robots meta`);
  });
  const links = $(`main a[href="${target}"]`).filter((_, el) =>
    !$(el).is('[rel~="nofollow" i], [download]') && !$(el).closest('[hidden], [inert], [aria-hidden="true"]').length);
  assert(links.text().trim(), `${path} missing followed link to ${target}`);
  return $;
}

async function probe(request) {
  const [home, spanish, directory, article, robots, xml] = await Promise.all(
    [...paths, '/robots.txt', '/sitemap.xml'].map(path => read(path, request)),
  );
  // Production deliberately serves one unrestricted group with its sitemap.
  assert.deepEqual(robots.split(/\r?\n/).map(line => line.trim()).filter(Boolean),
    ['User-agent: *', 'Allow: /', `Sitemap: ${origin}/sitemap.xml`], 'Unexpected robots.txt');
  page('/', home, '/guides/');
  page('/es/', spanish, '/es/guides/');
  const index = page('/es/guides/', directory, guide);
  const $ = page(guide, article, '/es/guides/');
  const sitemap = load(xml, { xml: true });
  const entry = sitemap('urlset > url').filter((_, el) => sitemap(el).children('loc').text() === origin + guide);
  assert(entry.length === 1, `${guide} missing or duplicated in sitemap`);
  const lastmod = entry.children('lastmod').text();
  assert(/^\d{4}-\d{2}-\d{2}$/.test(lastmod) && lastmod >= updatedAt,
    `${guide} invalid or stale sitemap date, expected at least ${updatedAt}`);
  const schema = JSON.parse($('script[type="application/ld+json"]').first().text())['@graph'];
  const post = schema.find(node => node['@type'] === 'BlogPosting' && node.mainEntityOfPage === origin + guide);
  assert(post?.dateModified === lastmod, `${guide} schema differs from sitemap`);
  const label = new Date(lastmod).toLocaleDateString('es', { dateStyle: 'long', timeZone: 'UTC' });
  const matches = time => time.attr('datetime') === lastmod && time.text().includes(label);
  assert(matches($('.byline time').last()), `${guide} byline differs from sitemap`);
  assert(matches(index(`a[href="${guide}"] time`)), `${guide} directory differs from sitemap`);
  return lastmod;
}

export async function checkSite({ request = fetch, sleep = delay } = {}) {
  // A Pages deploy can briefly serve a mix of revisions. Retry the entire snapshot.
  for (const wait of [30_000, 90_000]) {
    try { return await probe(request); }
    catch (error) {
      console.warn(`Retrying in ${wait / 1000}s after ${error.message}`);
      await sleep(wait);
    }
  }
  return probe(request);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`Live pages, crawl links, robots and sitemap passed. Spanish guide updated ${await checkSite()}.`);
}
