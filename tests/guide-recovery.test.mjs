import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';
import { collectGrowth } from '../scripts/growth/collect.mjs';
import { root } from '../scripts/growth/config.mjs';
import { validateGumOperation } from '../scripts/growth/gum.mjs';
import { readPrivate } from '../scripts/growth/storage.mjs';

const siteUrl = 'https://linktranscriber.com/';
const query = 'searchconsole.searchanalytics.query';
const inspect = 'searchconsole.urlInspection.index.inspect';
const paths = [
  '/fr/guides/transcribe-instagram-reel/', '/fr/guides/lecture-definition-boundaries/',
  '/es/guides/resumir-orden-acontecimientos-video/', '/zh-hans/guides/tutorial-checked-checklist/',
  '/guides/webinar-action-prerequisites/', '/guides/webinar-checked-actions/',
  '/guides/transcribe-social-video-link-iphone/', '/ru/guides/tutorial-checked-checklist/',
  '/guides/transcribe-x-video/', '/guides/transcribe-instagram-reel/',
];

function options(t) {
  const directory = mkdtempSync(resolve(tmpdir(), 'guide-recovery-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return { directory, now: new Date('2026-12-25T12:00:00Z'), refreshKeywords: () => ({ status: 'ready' }) };
}

test('only observe opts in, and fixtures never call Google', async t => {
  const previous = process.env.DAMAS_GUIDE_RECOVERY;
  t.after(() => {
    if (previous === undefined) delete process.env.DAMAS_GUIDE_RECOVERY;
    else process.env.DAMAS_GUIDE_RECOVERY = previous;
  });
  delete process.env.DAMAS_GUIDE_RECOVERY;
  const calls = [];
  const settings = { ...options(t), call: (op, args) => { calls.push([op, args]); return {}; } };
  for (const guideRecovery of [undefined, 'true', 'OBSERVE']) {
    const report = await collectGrowth({ ...settings, guideRecovery });
    assert.equal('guideRecovery' in report, false);
    assert.ok(calls.every(([op, args]) => op === query && args.body.dimensionFilterGroups));
  }
  process.env.DAMAS_GUIDE_RECOVERY = 'observe';
  calls.length = 0;
  const fixture = await collectGrowth({ ...settings, fixture: {} });
  assert.equal('guideRecovery' in fixture, false);
  assert.equal(calls.length, 0);
  const report = await collectGrowth(settings);
  assert.deepEqual(report.guideRecovery.property, { previous: null, current: null });
  assert.equal(calls.filter(([op]) => op === inspect).length, 10);
});

test('phase one reads two final property totals and only the ten published guide identities', async t => {
  const calls = [], settings = options(t);
  const totals = { clicks: 0, impressions: 17, position: 13.5 };
  const status = { verdict: 'PASS', coverageState: 'Indexed', lastCrawlTime: '2026-12-09T03:00:00Z',
    pageFetchState: 'SUCCESSFUL', robotsTxtState: 'ALLOWED', indexingState: 'INDEXING_ALLOWED' };
  const report = await collectGrowth({ ...settings, guideRecovery: 'observe', call(op, args) {
    calls.push([op, args]);
    if (op === inspect) {
      const url = args.body.inspectionUrl;
      return { inspectionResult: { indexStatusResult: {
        ...status, googleCanonical: url, userCanonical: url, referringUrls: ['private'], sitemap: ['private'],
      } } };
    }
    if (args.body.aggregationType === 'byProperty') return { rows: [{ ...totals, ctr: 0 }] };
    return {};
  } });
  const recovery = report.guideRecovery;
  assert.equal(recovery.schemaVersion, 1);
  assert.deepEqual(readPrivate('latest.json', settings.directory).guideRecovery, recovery);
  assert.deepEqual(recovery.property, { previous: totals, current: totals });
  const aggregates = calls.filter(([op, args]) => op === query && !args.body.dimensionFilterGroups);
  assert.deepEqual(aggregates, ['previous', 'current'].map(period => [query, {
    siteUrl, body: { ...report.windows[period], type: 'web', dataState: 'final', dimensions: [], aggregationType: 'byProperty' },
  }]));
  assert.equal(calls.filter(([, args]) => args.body.aggregationType === 'byPage').length, 2);
  assert.equal(calls.filter(([op]) => op === inspect).length, paths.length);
  for (const [op, args] of calls) assert.equal(validateGumOperation(op, args), 'damas-searchconsole');
  assert.deepEqual(Object.keys(recovery.inspections).sort(), [...paths].sort());
  for (const path of paths) {
    const [, locale = 'en', slug] = path.match(/^\/(?:([^/]+)\/)?guides\/([^/]+)\/$/);
    const source = readFileSync(resolve(root, 'content/guides', locale, slug + '.md'), 'utf8');
    const meta = parse(source.split('---')[1]);
    assert.deepEqual([meta.locale, meta.slug, meta.status], [locale, slug, 'published']);
    const url = new URL(path, siteUrl).href;
    assert.deepEqual(recovery.inspections[path], { ...status, googleCanonical: url, userCanonical: url });
  }
});

test('missing rows, incomplete windows and failed inspections are isolated from measured zeros and earlier reads', async t => {
  const settings = options(t);
  const totals = { clicks: 0, impressions: 0, position: 0 };
  const properties = [{ rows: [] }, { rows: [totals] }, { metadata: { firstIncompleteDate: '2026-12-20' }, rows: [totals] }];
  const call = (op, { body }) => {
    if (op === inspect) {
      if (body.inspectionUrl.endsWith(paths[0])) throw new Error('private provider error');
      if (body.inspectionUrl.endsWith(paths[1])) return { inspectionResult: { indexStatusResult: { verdict: {}, error: 'private' } } };
      return { inspectionResult: { indexStatusResult: { verdict: 'NEUTRAL' } } };
    }
    if (body.aggregationType === 'byProperty') {
      if (!properties.length) throw new Error('private provider error');
      return properties.shift();
    }
    if (body.aggregationType === 'byPage') return { rows: [{ keys: [new URL(paths[0], siteUrl).href], ...totals }] };
    return { rows: body.dimensions.length ? [] : [totals] };
  };
  const report = await collectGrowth({ ...settings, guideRecovery: 'observe', call });
  assert.equal(report.status, 'ready');
  assert.equal(report.requiresAction, false);
  assert.deepEqual(report.guideVisibility.current.pages[paths[0]], { clicks: 0, impressions: 0 });
  const { property, inspections } = report.guideRecovery;
  assert.deepEqual(property, { previous: null, current: { ...totals, position: null } });
  assert.equal(inspections[paths[0]], null);
  assert.equal(inspections[paths[1]], null);
  assert.deepEqual(inspections[paths.at(-1)], { verdict: 'NEUTRAL' });
  const retry = await collectGrowth({ ...settings, guideRecovery: 'observe', call });
  assert.deepEqual(retry.guideRecovery.property, { previous: null, current: null });
  assert.doesNotMatch(JSON.stringify(readPrivate('latest.json', settings.directory).guideRecovery), /private/);
});
