import 'server-only';

import { getTranslations } from 'next-intl/server';

/**
 * The site's questions and answers (spec 20 §4.8): one list, read by `/faq` and by the question
 * blocks of the home and pricing pages, so an answer is written once. Texts live in
 * `MarketingFaq.items.<id>`; answers about data must match the privacy policy.
 *
 * Step 4 of the spec brought the six the home page shows; step 8 adds the rest of §4.8 and the
 * groups of `/faq`.
 */
export type FaqId =
  | 'studyLevel'
  | 'studyExam'
  | 'studyLanguages'
  | 'checkWriting'
  | 'voiceRecordings'
  | 'payFree';

export type FaqEntry = { id: FaqId; question: string; answer: string };

/** The six main questions of the home page (spec 20 §4.1, block 8), in their order. */
export const HOME_FAQ: readonly FaqId[] = [
  'studyLevel',
  'studyExam',
  'studyLanguages',
  'checkWriting',
  'voiceRecordings',
  'payFree',
];

/** The entries asked for, in the order asked, in the request's locale. */
export async function readFaq(ids: readonly FaqId[]): Promise<FaqEntry[]> {
  const t = await getTranslations('MarketingFaq.items');
  // Explicit keys, never template strings (spec 20 §6).
  const all: Record<FaqId, { question: string; answer: string }> = {
    studyLevel: { question: t('studyLevel.question'), answer: t('studyLevel.answer') },
    studyExam: { question: t('studyExam.question'), answer: t('studyExam.answer') },
    studyLanguages: { question: t('studyLanguages.question'), answer: t('studyLanguages.answer') },
    checkWriting: { question: t('checkWriting.question'), answer: t('checkWriting.answer') },
    voiceRecordings: {
      question: t('voiceRecordings.question'),
      answer: t('voiceRecordings.answer'),
    },
    payFree: { question: t('payFree.question'), answer: t('payFree.answer') },
  };
  return ids.map((id) => ({ id, ...all[id] }));
}
