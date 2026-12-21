import type { Post } from './posts';

// Order each topic by reader task. Localized slugs and translation groups can
// differ even for similar tasks. This never changes hreflang or canonical URLs.
const topics: Record<string, string[]> = {
  transcription: [
    'transcribe-social-video-link-iphone', 'youtube-missing-transcript', 'transcribe-instagram-reel',
    'instagram-speech-caption-check', 'transcribe-instagram-reel-series-in-order', 'transcribe-x-video',
    'x-summary-post-context',
  ],
  translation: [
    'translate-social-video-iphone', 'translate-youtube-video-to-french',
    'youtube-translation-without-captions', 'translate-long-x-video',
    'transcript-translation-meaning-check', 'video-cevirisinde-kisi-nesne', 'video-bilingual-glossary',
    'bilingual-lecture-recall',
  ],
  webinars: [
    'webinar-questions-answers', 'lecture-qa-partial-answers-summary-zh-hans', 'webinar-checked-actions',
    'webinar-action-prerequisites', 'product-demo-requirements',
  ],
  interviews: [
    'verify-interview-quotes', 'interview-theme-matrix', 'interview-numerical-comparisons',
    'narrated-event-timeline', 'summarize-video-corrections', 'share-checked-video-notes',
  ],
  summaries: [
    'summarize-video-transcript-iphone', 'personnaliser-resume-video-deux-publics',
    'video-topic-navigation', 'video-topic-summary-index', 'summarize-video-rule-exceptions',
    'summarize-video-alternatives', 'lecture-scenarios-summary', 'lecture-risk-response-summary',
  ],
  tutorials: [
    'tutorial-checked-checklist', 'tutorial-result-mismatch', 'video-steps-teaching-handoff',
  ],
  lectures: [
    'youtube-lecture-study-guide', 'lecture-study-notes', 'lecture-definition-boundaries',
    'lecture-analogy-limits', 'lecture-argument-map', 'summarize-lecture-open-questions',
    'youtube-video-mind-map', 'compare-lecture-study-guides', 'begriff-zwei-vorlesungen-lernleitfaden',
    'banding-peta-minda-dua-video',
  ],
  revision: [
    'lecture-quiz-answer-choices', 'video-quiz-answer-reasoning', 'lecture-quiz-explanation-review',
    'video-flashcards-recall-steps', 'flashcards-without-video-context',
    'zh-hans-video-flashcards-question-context', 'cartes-revision-correction-cours',
    'cartes-revision-graphique-video', 'comparer-cartes-deux-cours',
  ],
  evidence: [
    'study-guide-lecture-chart', 'study-guide-hypothesis-observation',
    'lernleitfaden-beobachtung-vermutung', 'summarize-experiment-prediction-results',
    'summarize-repeated-trial-variation', 'summarize-video-causal-claims',
  ],
  numbers: [
    'summarize-video-survey-sample', 'summarize-video-cumulative-period-counts',
    'summarize-approximate-measurements', 'video-cost-summary',
  ],
};

export function guideSections(posts: Post[]) {
  const remaining = new Map(posts.map(post => [post.translationKey, post]));
  const sections: { id: string; guides: Post[] }[] = [];
  for (const [id, keys] of Object.entries(topics)) {
    const guides: Post[] = [];
    for (const key of keys) {
      const guide = remaining.get(key);
      if (guide) {
        guides.push(guide);
        remaining.delete(key);
      }
    }
    if (guides.length) sections.push({ id, guides });
  }
  // A new publication stays visible even before an editor assigns a topic.
  if (remaining.size) sections.push({ id: 'other', guides: [...remaining.values()] });
  return sections;
}

// Supplement authored links with the adjacent steps of this task only.
export function relatedGuides(post: Post, localized: Post[], linkedSlugs: Set<string>) {
  const section = guideSections(localized).find(group =>
    group.id !== 'other' && group.guides.some(guide => guide.slug === post.slug));
  const bySlug = new Map(localized.map(guide => [guide.slug, guide]));
  const candidates = post.related.map(slug => bySlug.get(slug));
  if (section) {
    const index = section.guides.findIndex(guide => guide.slug === post.slug);
    candidates.push(section.guides[index - 1], section.guides[index + 1]);
  }
  return [...new Set(candidates)].filter((guide): guide is Post =>
    !!guide && guide.slug !== post.slug && !linkedSlugs.has(guide.slug));
}
