import { marked, Renderer, type Tokens } from 'marked';
import verification from './content/site-verification.json';
import product from './content/product-facts.json';
import landing from './content/landing.json';
import platformAssets from './content/platform-assets.json';
import type { Post } from './posts';
import { guideSections, relatedGuides } from './guide-topics';
import { guideImageReferences, reviewedGuideImage } from './guide-media';
import type { LegalPageContent, PageSubsection } from './content/legal/types';
import { appUrl, campaign, date, escape as e, localPath, locales, origin, siteName, sitePath, texts, type Locale } from './site';
type Alternates = Partial<Record<Locale, string>>;
const organization = { '@type': 'Organization', '@id': `${origin}/#organization`, name: 'Damas Technologies LLC', url: origin, email: 'hi@damastechnologies.com' };
const asset = (name: string) => sitePath(`/assets/${name}`);
const link = (url: string, label: string, attrs = '') => `<a href="${e(url)}" ${attrs}>${e(label)}</a>`;
const download = (locale: Locale, placement: string, slug = '') => link(campaign(locale, placement, slug), texts[locale].download, 'class="button" data-download="true"');
class GuideRenderer extends Renderer {
  readonly linkedSlugs = new Set<string>();
  constructor(private locale: Locale) { super(); }
  link(token: Tokens.Link) {
    const url = new URL(token.href, origin);
    const prefix = localPath(this.locale, '/guides/');
    if (url.origin === origin && url.pathname.startsWith(prefix)) {
      this.linkedSlugs.add(url.pathname.slice(prefix.length).split('/')[0]);
    }
    return super.link(token);
  }
  image(token: Tokens.Image) {
    const size = reviewedGuideImage(token);
    let image = super.image(token).replace(/^<img /, `<img width="${size.width}" height="${size.height}" loading="lazy" decoding="async" `);
    if (token.href === product.insightStudio.screenshots.iphoneTranscript.file.replace(/^public/, '')) {
      // Reuse the reviewed transcript's existing derivatives. Keep WebP as the
      // canonical image for article/social metadata and offer AVIF in the page.
      const sizes = '(max-width: 440px) calc(100vw - 40px), 380px';
      const sources = (format: string) => [630, 960].map(width => `${asset(`screen-transcript-${width}.${format}`)} ${width}w`).join(', ');
      image = `<picture><source type="image/avif" srcset="${sources('avif')}" sizes="${sizes}">${image.replace(/^<img /, `<img srcset="${sources('webp')}" sizes="${sizes}" `)}</picture>`;
    }
    if (!token.title) return image;
    const figureClass = size.height > size.width ? 'guide-figure guide-figure-portrait' : 'guide-figure';
    return `<figure class="${figureClass}">${image}<figcaption>${e(token.title)}</figcaption></figure>`;
  }
  paragraph(token: Tokens.Paragraph) {
    const content = this.parser.parseInline(token.tokens);
    // A captioned image is flow content. Keep it out of a <p>, including when
    // the author uses a reference image or puts explanatory text beside it.
    return /<figure class="guide-figure[ "]/.test(content) ? `<div class="guide-illustrated-paragraph">${content}</div>\n` : `<p>${content}</p>\n`;
  }
}
function platformIcon(id: 'youtube' | 'x' | 'instagram') {
  const icon = platformAssets.platforms[id] as { file: string; inlineSvg: string | null };
  return icon.inlineSvg
    ? icon.inlineSvg.replace(/<svg\b/, '<svg class="platform-icon" aria-hidden="true" focusable="false"')
    : `<img class="platform-icon" src="${asset(icon.file.replace('public/assets/', ''))}" width="24" height="24" alt="" aria-hidden="true">`;
}
function heroDownload(locale: Locale) {
  const t = texts[locale], l = landing[locale], badge = platformAssets.badges[locale];
  // Vite applies the deployment base when bundling this generated asset.
  const qrImage = `/assets/app-store-qr-${locale}.svg?no-inline`;
  return `<div class="hero-download"><a class="store-badge" href="${e(campaign(locale, 'hero'))}" data-download="true" aria-label="${e(t.download)}"><img src="${asset(`app-store-badge-${locale}.svg`)}" width="${Math.round(badge.width)}" height="${Math.round(badge.height)}" style="aspect-ratio:${badge.width}/${badge.height}" alt=""></a><a class="app-store-qr" href="${e(campaign(locale, 'hero-qr'))}" data-download="true" aria-label="${e(t.qrCodeLabel)}: ${e(t.download)}"><img src="${qrImage}" width="144" height="144" alt=""><span>${e(t.qrCodeLabel)}</span></a></div><p class="device-availability">${e(l.deviceAvailability)}</p><p class="fine device-requirements">${e(l.deviceRequirements)}</p>`;
}
function navigation(locale: Locale, alternates: Alternates) {
  const t = texts[locale];
  return `<a class="skip" href="#main">${e(t.skipToContent)}</a><header class="site-header wrap"><a class="brand" href="${sitePath(localPath(locale))}"><img src="${asset('damas-icon.webp')}" width="44" height="44" alt=""><span>Damas<small>Link Transcriber</small></span></a><nav aria-label="${e(t.breadcrumbHome)}">${link(sitePath(localPath(locale, '/#features')), t.nav.features)}${link(sitePath(localPath(locale, '/guides/')), t.nav.guides)}${link(sitePath(localPath(locale, '/media-kit/')), t.nav.mediaKit)}</nav><details class="languages"><summary>${e(t.languageLabel)} <span aria-hidden="true">⌄</span></summary><ul>${locales.map(l => `<li>${link(sitePath(alternates[l] || localPath(l, '/guides/')), texts[l].name, `lang="${texts[l].htmlLang}" ${l === locale ? 'aria-current="page"' : ''}`)}</li>`).join('')}</ul></details></header>`;
}
function footer(locale: Locale) {
  const t = texts[locale];
  return `<footer class="wrap"><a class="brand" href="${sitePath(localPath(locale))}">Damas</a><p>${e(t.footerNote)}</p><nav aria-label="${e(t.legalLinks.privacy)}">${link(sitePath(localPath(locale, '/privacy-policy.html')), t.legalLinks.privacy)}${link(sitePath(localPath(locale, '/terms-of-use.html')), t.legalLinks.terms)}${link(sitePath(localPath(locale, '/support.html')), t.legalLinks.support)}${link('mailto:hi@damastechnologies.com', 'hi@damastechnologies.com')}</nav><small>© Damas Technologies LLC</small><small class="asset-attribution">${e(t.assetAttribution)}</small></footer>`;
}
export function page(locale: Locale, path: string, title: string, description: string, content: string, options: { alternates?: Alternates; schema?: object[]; noindex?: boolean; image?: string | null; imageAlt?: string } = {}) {
  const t = texts[locale];
  const alternatives = options.alternates || Object.fromEntries(locales.map(l => [l, localPath(l, path.replace(new RegExp(`^/${locale}(?=/)`), ''))]));
  const canonical = origin + path;
  const google = verification.googleSiteVerification;
  const socialImage = options.image === null ? null : options.image || `${origin}/assets/illustration-connections-960.webp`;
  const socialImageMeta = socialImage ? `<meta property="og:image" content="${e(socialImage)}">${options.imageAlt ? `<meta property="og:image:alt" content="${e(options.imageAlt)}">` : ''}` : '';
  const twitterImageMeta = socialImage ? `<meta name="twitter:image" content="${e(socialImage)}">${options.imageAlt ? `<meta name="twitter:image:alt" content="${e(options.imageAlt)}">` : ''}` : '';
  const schema = JSON.stringify({ '@context': 'https://schema.org', '@graph': [organization, ...(path === localPath(locale) ? [{ '@type': 'WebSite', '@id': `${origin}/#website`, url: origin + '/', name: siteName, alternateName: 'Damas' }] : []), ...(options.schema || [])] }).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="${e(t.htmlLang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title><meta name="description" content="${e(description)}"><meta name="robots" content="${options.noindex ? 'noindex,follow' : 'index,follow'}"><link rel="canonical" href="${e(canonical)}">${Object.entries(alternatives).map(([lang, route]) => `<link rel="alternate" hreflang="${texts[lang as Locale].htmlLang}" href="${e(origin + route)}">`).join('')}${alternatives.en ? `<link rel="alternate" hreflang="x-default" href="${e(origin + alternatives.en)}">` : ''}${google ? `<meta name="google-site-verification" content="${e(google)}">` : ''}<meta property="og:type" content="${options.schema?.some(s => (s as any)['@type'] === 'BlogPosting') ? 'article' : 'website'}"><meta property="og:site_name" content="${e(siteName)}"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:url" content="${e(canonical)}">${socialImageMeta}<meta name="twitter:card" content="${socialImage ? 'summary_large_image' : 'summary'}"><meta name="twitter:title" content="${e(title)}"><meta name="twitter:description" content="${e(description)}">${twitterImageMeta}<meta name="theme-color" content="#43274f"><link rel="icon" href="${sitePath('/favicon.ico')}" sizes="16x16 32x32 48x48"><link rel="icon" type="image/png" sizes="96x96" href="${sitePath('/favicon.png')}"><link rel="apple-touch-icon" sizes="180x180" href="${sitePath('/apple-touch-icon.png')}"><link rel="stylesheet" href="${asset('site.css')}"><script type="application/ld+json">${schema}</script></head><body>${navigation(locale, alternatives)}<main id="main" tabindex="-1">${content}</main>${footer(locale)}</body></html>`;
}
function guideCards(locale: Locale, posts: Post[], label: 'number' | 'date' = 'number') {
  const t = texts[locale];
  const cards = posts.map((post, index) => {
    const caption = label === 'date'
      ? `<time class="number" datetime="${post.updatedAt}">${e(post.updatedAt === post.publishedAt ? t.published : t.updated)} ${e(date(post.updatedAt, locale))}</time>`
      : `<span class="number">${String(index + 1).padStart(2, '0')}</span>`;
    return `<a class="guide-card" href="${sitePath(localPath(locale, `/guides/${post.slug}/`))}">${caption}<h3>${e(post.title)}</h3><p>${e(post.description)}</p><span class="text-link">${e(t.readGuide)} <span aria-hidden="true">↗</span></span></a>`;
  });
  return `<div class="guide-grid">${cards.join('')}</div>`;
}
export function home(locale: Locale, posts: Post[]) {
  const t = texts[locale], l = landing[locale];
  const drawing = (name: string, alt: string, priority = false) => `<picture><source type="image/avif" srcset="${asset(`illustration-${name}-480.avif`)} 480w, ${asset(`illustration-${name}-720.avif`)} 720w, ${asset(`illustration-${name}-960.avif`)} 960w" sizes="(max-width:720px) 90vw, 480px"><img src="${asset(`illustration-${name}-960.webp`)}" srcset="${asset(`illustration-${name}-480.webp`)} 480w, ${asset(`illustration-${name}-720.webp`)} 720w, ${asset(`illustration-${name}-960.webp`)} 960w" sizes="(max-width:720px) 90vw, 480px" width="1536" height="1024" alt="${e(alt)}" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'}></picture>`;
  const screen = (name: string, caption: string) => {
    const ipad = name !== 'transcript';
    const prefix = ipad ? `insight-studio-ipad-${name}` : `screen-${name}`;
    const widths = ipad ? [800, 1440] : [630, 960];
    const sizes = ipad ? '(max-width:720px) 90vw, (max-width:1000px) 85vw, 720px' : '(max-width:720px) 65vw, 240px';
    const device = ipad ? 'iPad' : 'iPhone';
    return `<figure class="app-screen app-screen-${ipad ? 'ipad' : 'iphone'}"><picture><source type="image/avif" srcset="${widths.map(w => `${asset(`${prefix}-${w}.avif`)} ${w}w`).join(', ')}" sizes="${sizes}"><img src="${asset(`${prefix}-${widths[0]}.webp`)}" srcset="${widths.map(w => `${asset(`${prefix}-${w}.webp`)} ${w}w`).join(', ')}" sizes="${sizes}" width="${ipad ? 2420 : 1206}" height="${ipad ? 1668 : 2622}" loading="lazy" decoding="async" alt="${e(`${caption} — Damas ${ipad ? 'Insight Studio · ' : ''}${device}`)}"></picture><figcaption><span class="screen-device">${device}</span>${e(caption)}</figcaption></figure>`;
  };
  const pairs = [['summary', 'mind-map'], ['checklist', 'transcript'], ['quiz', 'flashcards']];
  const headlineSeparator = locale === 'ja' || locale === 'zh-hans' ? '' : ' ';
  const featuredSlugs = [
    'transcribe-social-video-link-iphone', 'translate-social-video-iphone', 'transcribe-instagram-reel',
    'transcribe-x-video', 'translate-long-x-video', 'transcript-translation-meaning-check',
  ];
  const featured = featuredSlugs.flatMap(slug => { const post = posts.find(p => p.slug === slug); return post ? [post] : []; });
  const scribble = `<svg class="scribble" viewBox="0 0 180 60" fill="none" aria-hidden="true"><path d="M8 40C37 9 84 13 104 25c20 13-17 28-26 14-8-14 33-25 78-12m-17-13 23 13-23 13" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const content = `<section class="hero wrap"><div class="hero-copy"><p class="eyebrow hero-kicker"><span aria-hidden="true">✳</span> ${e(l.heroKicker)}</p><h1>${e(l.heroStart)}${headlineSeparator}<span class="marked">${e(l.heroAccent)}</span></h1><p class="lead">${e(l.heroDescription)}</p>${heroDownload(locale)}<p class="fine">${e(l.heroNote)}</p></div><div class="hero-art">${drawing('connections', l.heroArtAlt, true)}${scribble}<div class="platform-support"><p class="platform-label">${e(l.supportedLinksLabel)}</p><div class="platforms"><span data-platform="youtube">${platformIcon('youtube')}YouTube</span><span data-platform="x">${platformIcon('x')}X</span><span data-platform="instagram">${platformIcon('instagram')}Instagram</span></div></div></div></section>
  <div class="facts wrap">${t.facts.map((f: { value: string; label: string }) => `<div><strong>${e(f.value)}</strong><span>${e(f.label)}</span></div>`).join('')}</div>
  <section class="workflow wrap"><div class="section-heading"><p class="eyebrow">Damas</p><h2>${e(l.foundationTitle)}</h2><p>${e(l.foundationBody)}</p></div><h3 class="workflow-title">${e(l.howTitle)}</h3><ol class="steps">${l.steps.map(s => `<li><h3>${e(s.title)}</h3><p>${e(s.body)}</p></li>`).join('')}</ol></section>
  <section class="outcomes" id="features"><div class="wrap"><div class="section-heading"><p class="eyebrow">${e(t.nav.features)}</p><h2>${e(l.outcomesTitle)}</h2><p>${e(l.outcomesIntro)}</p></div>${l.outcomes.map((o, i) => `<article class="outcome outcome-${i}"><div class="outcome-copy"><p class="eyebrow"><span class="chapter">0${i + 1}</span> ${e(o.kicker)}</p><h3>${e(o.title)}</h3><p>${e(o.body)}</p><ul class="benefits">${o.bullets.map(b => `<li>${e(b)}</li>`).join('')}</ul>${i === 0 ? `<p class="fine">${e(l.screenshotsNote)}</p>` : ''}</div><div class="screens-pair">${pairs[i].map((name, n) => screen(name, o.captions[n])).join('')}</div></article>`).join('')}</div></section>
  <section class="tailor wrap"><div class="editorial-art">${drawing('tailored', l.artAlts[1])}</div><div><p class="eyebrow">${e(l.tailorKicker)}</p><h2>${e(l.tailorTitle)}</h2><p class="lead">${e(l.tailorBody)}</p><ul class="control-chips">${l.controls.map(c => `<li>${e(c)}</li>`).join('')}</ul><div class="saved-note"><span aria-hidden="true">✎</span><div><h3>${e(l.saveTitle)}</h3><p>${e(l.saveBody)}</p></div></div></div></section>
  <section class="usage"><div class="wrap usage-layout"><div><h2>${e(l.usageTitle)}</h2><div class="usage-blocks">${l.usageBlocks.map((b, i) => `<article><span class="usage-symbol" aria-hidden="true">${i === 0 ? '◎' : '✓'}</span><div><h3>${e(b.title)}</h3><p>${e(b.body)}</p></div></article>`).join('')}</div></div><div class="editorial-art">${drawing('ready', l.artAlts[2])}</div></div></section>
  <section class="wrap featured-guides"><div class="section-heading"><p class="eyebrow">${e(t.nav.guides)}</p><h2>${e(l.guidesTitle)}</h2><p>${e(l.guidesIntro)}</p></div>${guideCards(locale, featured)}<p class="all-guides">${link(sitePath(localPath(locale, '/guides/')), l.allGuides + ' ↗', 'class="text-link"')}</p></section>
  <section class="wrap faq"><div><p class="eyebrow">Damas</p><h2>${e(l.faqTitle)}</h2><p>${e(t.privacyNote)}</p></div><div>${l.faqs.map(f => `<details><summary>${e(f.q)}</summary><p>${e(f.a)}</p></details>`).join('')}</div></section>
  <section class="closing wrap"><span class="closing-spark" aria-hidden="true">✳</span><h2>${e(l.closingTitle)}</h2><p>${e(l.closingBody)}</p>${download(locale, 'footer')}<p class="fine">${e(t.limitsBody)}</p></section>`;
  return page(locale, localPath(locale), l.title, l.description, content, { imageAlt: l.heroArtAlt, alternates: Object.fromEntries(locales.map(lang => [lang, localPath(lang)])), schema: [{ '@type': 'MobileApplication', '@id': `${origin}/#app`, name: 'Damas - Video Link Transcriber', applicationCategory: 'ProductivityApplication', operatingSystem: product.operatingSystems, downloadUrl: appUrl, publisher: { '@id': organization['@id'] }, inLanguage: locales.map(lang => texts[lang].htmlLang), description: l.description, screenshot: ['summary', 'mind-map', 'checklist', 'quiz', 'flashcards'].map(name => `${origin}/assets/insight-studio-ipad-${name}-1440.webp`), featureList: product.features }] });
}
export function breadcrumbs(locale: Locale, title: string, path: string, guide = false) {
  const t = texts[locale];
  const entries = [{ name: t.breadcrumbHome, item: origin + localPath(locale) }, ...(guide ? [{ name: t.breadcrumbGuides, item: origin + localPath(locale, '/guides/') }] : []), { name: title, item: origin + path }];
  return { html: `<nav class="breadcrumbs" aria-label="${e(t.breadcrumbLabel)}">${entries.map((entry, i) => i === entries.length - 1 ? `<span aria-current="page">${e(entry.name)}</span>` : link(sitePath(new URL(entry.item).pathname), entry.name)).join('<span aria-hidden="true">/</span>')}</nav>`, schema: { '@type': 'BreadcrumbList', itemListElement: entries.map((entry, i) => ({ '@type': 'ListItem', position: i + 1, ...entry })) } };
}
export function guideIndex(locale: Locale, posts: Post[]) {
  const t = texts[locale], path = localPath(locale, '/guides/'), crumb = breadcrumbs(locale, t.nav.guides, path);
  const sections = guideSections(posts);
  const navigation = `<nav class="topic-nav" aria-label="${e(t.nav.guides)}">${sections.map(({ id }) =>
    link('#' + id, t.guideTopics[id])).join('')}</nav>`;
  const library = sections.map(({ id, guides }) =>
    `<section class="guide-topic" id="${id}"><h2>${e(t.guideTopics[id])}</h2>${guideCards(locale, guides, 'date')}</section>`
  ).join('');
  return page(locale, path, `${t.guidesTitle} | Damas`, t.guidesIntro, `<section class="wrap library">${crumb.html}<p class="eyebrow">Damas</p><h1>${e(t.guidesTitle)}</h1><p class="lead">${e(t.guidesIntro)}</p>${navigation}${library}</section>`, { alternates: Object.fromEntries(locales.map(l => [l, localPath(l, '/guides/')])), schema: [crumb.schema] });
}
export function article(post: Post, posts: Post[]) {
  const t = texts[post.locale], path = localPath(post.locale, `/guides/${post.slug}/`), crumb = breadcrumbs(post.locale, post.title, path, true);
  const firstImage = guideImageReferences(post.body)[0];
  const alternates = Object.fromEntries(posts.filter(p => p.translationKey === post.translationKey).map(p => [p.locale, localPath(p.locale, `/guides/${p.slug}/`)]));
  const renderer = new GuideRenderer(post.locale);
  const body = marked.parse(post.body, { async: false, renderer }).replace('</p>', `</p><p class="guide-action">${download(post.locale, 'guide-intro', post.slug)}</p>`).replace(/(href|src)="(\/(?!\/)[^"]*)"/g, (_, attribute, route) => `${attribute}="${sitePath(route)}"`);
  const related = relatedGuides(post, posts.filter(p => p.locale === post.locale), renderer.linkedSlugs);
  const recommendations = related.length ? `<section class="related"><h2>${e(t.relatedTitle)}</h2>${guideCards(post.locale, related)}</section>` : '';
  const content = `<section class="wrap article-wrap">${crumb.html}<header class="article-heading"><p class="eyebrow">${e(t.nav.guides)} · Damas</p><h1>${e(post.title)}</h1><p class="lead">${e(post.description)}</p><p class="byline">Damas Technologies LLC · ${e(t.published)} <time datetime="${post.publishedAt}">${e(date(post.publishedAt, post.locale))}</time>${post.updatedAt !== post.publishedAt ? ` · ${e(t.updated)} <time datetime="${post.updatedAt}">${e(date(post.updatedAt, post.locale))}</time>` : ''}</p></header><div class="article-layout"><article class="prose">${body}<aside class="article-download"><h2>${e(t.downloadCTA)}</h2><p>${e(t.heroNote)}</p>${download(post.locale, 'guide', post.slug)}</aside><section class="sources"><h2>${e(t.sourceTitle)}</h2><ul>${post.sources.map(s => `<li>${link(s.url, s.title)}</li>`).join('')}</ul></section></article></div>${recommendations}</section>`;
  return page(post.locale, path, `${post.title} | Damas`, post.description, content, { alternates, image: firstImage ? origin + firstImage.href : null, imageAlt: firstImage?.alt, schema: [crumb.schema, { '@type': 'BlogPosting', headline: post.title, description: post.description, datePublished: post.publishedAt, dateModified: post.updatedAt, inLanguage: t.htmlLang, mainEntityOfPage: origin + path, author: { '@id': organization['@id'] }, publisher: { '@id': organization['@id'] }, ...(firstImage ? { image: origin + firstImage.href } : {}) }] });
}
export function mediaKit(locale: Locale) {
  const t = texts[locale], m = t.mediaKit, path = localPath(locale, '/media-kit/'), crumb = breadcrumbs(locale, t.nav.mediaKit, path);
  return page(locale, path, `${m.title} | Damas`, m.description, `<section class="wrap library">${crumb.html}<p class="eyebrow">Damas Technologies LLC</p><h1>${e(m.title)}</h1><p class="lead">${e(m.intro)}</p><div class="media-art"><img src="${asset('damas-editorial-artwork.webp')}" width="1672" height="941" alt="${e(m.artworkCaption)}"><p class="fine">${e(m.artworkCaption)}</p>${link(asset('damas-editorial-artwork.png'), m.artworkTitle, 'class="text-link" download')}</div><h2>${e(m.downloadAssets)}</h2><div class="media-downloads">${link(asset('damas-icon.png'), m.icon, 'download')}${['01-links', '02-languages', '03-transcript', '04-summary', '06-long-translation'].map((f, i) => link(asset(f + '.png'), `${m.screenshots} ${i + 1}`, 'download')).join('')}${link(asset('damas-preview.mp4'), m.video, 'download')}</div><div class="media-facts"><h2>${e(m.releaseTitle)}</h2><p>${e(m.releaseBody)}</p><p>${e(t.limitsBody)}</p><p>${e(m.trademark)}</p><p>${e(m.contact)} ${link('mailto:hi@damastechnologies.com', 'hi@damastechnologies.com')}</p>${download(locale, 'media')}</div></section>`, { alternates: Object.fromEntries(locales.map(l => [l, localPath(l, '/media-kit/')])), schema: [crumb.schema] });
}
function subsection(section: PageSubsection, level = 2): string {
  return `${section.title ? `<h${level}>${e(section.title)}</h${level}>` : ''}${(section.paragraphs || []).map(p => `<p>${p}</p>`).join('')}${section.list ? `<ul>${section.list.map(p => `<li>${p}</li>`).join('')}</ul>` : ''}${section.orderedList ? `<ol>${section.orderedList.map(p => `<li>${p}</li>`).join('')}</ol>` : ''}`;
}
export function legal(locale: Locale, document: LegalPageContent) {
  const path = localPath(locale, document.path), crumb = breadcrumbs(locale, document.heading, path);
  const content = `<section class="wrap legal-wrap">${crumb.html}<h1>${e(document.heading)}</h1><p class="lead">${e(document.subtitle)}</p>${document.meta ? `<p class="fine">${e(texts[locale].updated)}: ${e(document.meta.lastUpdated)} · ${e(texts[locale].effectiveDateLabel)}: ${e(document.meta.effectiveDate)}</p>` : ''}<article class="prose legal-prose">${document.sections.map(s => `<section>${subsection(s)}${(s.subsections || []).map(sub => subsection(sub, 3)).join('')}${s.table ? `<div class="table-scroll"><table><thead><tr>${s.table.headers.map(h => `<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${s.table.rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}${s.variant === 'contact-box' ? link('mailto:hi@damastechnologies.com', 'hi@damastechnologies.com', 'class="text-link"') : ''}</section>`).join('')}</article></section>`;
  const localizedContent = content.replace(/href="(https:\/\/(?:www\.)?damascenerose\.com)?(\/[^"\s]*)?"/g, (match, host, route) => {
    if (!host && !route) return match;
    const target = route || '/';
    const translated = ['/', '/privacy-policy.html', '/terms-of-use.html', '/support.html'].includes(target) ? localPath(locale, target) : target;
    return `href="${e(sitePath(translated))}"`;
  });
  const title = locale === 'en' ? document.documentTitle : `${document.documentTitle} · ${texts[locale].name}`;
  return page(locale, path, title, document.subtitle, localizedContent, { alternates: Object.fromEntries(locales.map(l => [l, localPath(l, document.path)])), schema: [crumb.schema] });
}
export function notFound() {
  const t = texts.en.notFound;
  return page('en', '/404.html', `${t.title} | Damas`, t.body, `<section class="wrap not-found"><p class="eyebrow">404</p><h1>${e(t.title)}</h1><p class="lead">${e(t.body)}</p>${link(sitePath('/'), t.back, 'class="button"')}</section>`, { noindex: true, alternates: {} });
}
