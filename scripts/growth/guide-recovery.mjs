import { config } from './config.mjs';

// Keep this sample fixed for comparisons across phase-one runs.
const paths = [
  '/fr/guides/transcribe-instagram-reel/',
  '/fr/guides/lecture-definition-boundaries/',
  '/es/guides/resumir-orden-acontecimientos-video/',
  '/zh-hans/guides/tutorial-checked-checklist/',
  '/guides/webinar-action-prerequisites/',
  '/guides/webinar-checked-actions/',
  '/guides/transcribe-social-video-link-iphone/',
  '/ru/guides/tutorial-checked-checklist/',
  '/guides/transcribe-x-video/',
  '/guides/transcribe-instagram-reel/',
];
const indexFields = [
  'verdict', 'coverageState', 'lastCrawlTime', 'googleCanonical', 'userCanonical',
  'pageFetchState', 'robotsTxtState', 'indexingState',
];

// A search may show several pages. Obtain the property aggregate directly.
async function propertyTotals(range, call) {
  const response = await call('searchconsole.searchanalytics.query', {
    siteUrl: config.siteUrl,
    body: { ...range, type: 'web', dataState: 'final', dimensions: [], aggregationType: 'byProperty' },
  });
  if (response.metadata?.firstIncompleteDate || response.metadata?.first_incomplete_date) return null;
  if (response.responseAggregationType && response.responseAggregationType !== 'byProperty') return null;
  if (response.rows?.length !== 1) return null;
  const { clicks, impressions, position } = response.rows[0];
  if (![clicks, impressions].every(value => Number.isFinite(value) && value >= 0)) return null;
  return { clicks, impressions, position: impressions && Number.isFinite(position) && position > 0 ? position : null };
}

async function inspectGuide(path, call) {
  const response = await call('searchconsole.urlInspection.index.inspect', {
    body: { siteUrl: config.siteUrl, inspectionUrl: new URL(path, config.siteUrl).href, languageCode: 'en-US' },
  });
  const result = response.inspectionResult?.indexStatusResult;
  const fields = indexFields.filter(key => typeof result?.[key] === 'string' && result[key].trim());
  return fields.length ? Object.fromEntries(fields.map(key => [key, result[key]])) : null;
}

export async function collectGuideRecovery(windows, call) {
  const property = {}, inspections = {};
  // Optional reads fail independently. Never persist provider errors or raw responses.
  for (const period of ['previous', 'current']) {
    property[period] = await propertyTotals(windows[period], call).catch(() => null);
  }
  for (const path of paths) {
    inspections[path] = await inspectGuide(path, call).catch(() => null);
  }
  return { schemaVersion: 1, property, inspections };
}
