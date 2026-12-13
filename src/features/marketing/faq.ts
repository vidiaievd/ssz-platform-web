import 'server-only';

import { getTranslations } from 'next-intl/server';

import { MARKETING_FACTS } from './facts';
import { PLANS } from './pricing';

/**
 * The site's questions and answers (spec 20 §4.8): one list, read by `/faq` and by the question
 * blocks of the home and pricing pages, so an answer is written once. Texts live in
 * `MarketingFaq.items.<id>`; answers about data must match the privacy policy.
 *
 * Step 4 of the spec brought the six the home page shows, step 5 the pronunciation page's three,
 * step 6 the payment questions of `/pricing`, step 7 the «For teachers» group of `/for-tutors`; step 8
 * added the rest of §4.8 and the four groups of `/faq` (`FAQ_GROUPS`).
 * A number in an answer that `pricing.ts` holds is passed in from there, never written in the text.
 */
export type FaqId =
  | 'studyLevel'
  | 'studyExam'
  | 'studyLanguages'
  | 'studyTime'
  | 'checkWriting'
  | 'voiceRecordings'
  | 'pronunciationAccuracy'
  | 'payFree'
  | 'payPlus'
  | 'payCancel'
  | 'payRefund'
  | 'micNeeded'
  | 'pronunciationSessions'
  | 'teachOwnStudents'
  | 'teachLearnerAi'
  | 'teachOwnCourse'
  | 'teachEarlyAccess';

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

/** The questions of `/features/pronunciation` (spec 20 §4.3, block 7), in their order. */
export const PRONUNCIATION_FAQ: readonly FaqId[] = [
  'micNeeded',
  'voiceRecordings',
  'pronunciationSessions',
];

/** The payment questions of `/pricing` (spec 20 §4.6; the «Payment» group of §4.8), in their order. */
export const PRICING_FAQ: readonly FaqId[] = ['payFree', 'payPlus', 'payCancel', 'payRefund'];

/** The «For teachers» group of §4.8, shown on `/for-tutors` (spec 20 §5.1, block 8), in its order. */
export const TEACHER_FAQ: readonly FaqId[] = [
  'teachOwnStudents',
  'teachLearnerAi',
  'teachOwnCourse',
  'teachEarlyAccess',
];

/** The four groups of `/faq` (spec 20 §4.8), in their order; every id is also usable on its own page. */
export const FAQ_GROUPS = [
  { id: 'study', ids: ['studyLevel', 'studyExam', 'studyLanguages', 'studyTime'] },
  {
    id: 'check',
    ids: ['checkWriting', 'pronunciationAccuracy', 'voiceRecordings', 'micNeeded'],
  },
  { id: 'pay', ids: ['payFree', 'payPlus', 'payCancel', 'payRefund'] },
  {
    id: 'teach',
    ids: ['teachOwnStudents', 'teachLearnerAi', 'teachOwnCourse', 'teachEarlyAccess'],
  },
] as const satisfies readonly { id: string; ids: readonly FaqId[] }[];

/** Seats of a workspace plan as a number for an answer; «by agreement» plans have none. */
function seatsOf(id: 'start' | 'tutor'): number {
  const seats = PLANS[id].studentSeats;
  return typeof seats === 'number' ? seats : 0;
}

/** The entries asked for, in the order asked, in the request's locale. */
export async function readFaq(ids: readonly FaqId[]): Promise<FaqEntry[]> {
  const t = await getTranslations('MarketingFaq.items');
  // Explicit keys, never template strings (spec 20 §6).
  const all: Record<FaqId, { question: string; answer: string }> = {
    studyLevel: { question: t('studyLevel.question'), answer: t('studyLevel.answer') },
    studyExam: { question: t('studyExam.question'), answer: t('studyExam.answer') },
    studyLanguages: { question: t('studyLanguages.question'), answer: t('studyLanguages.answer') },
    studyTime: { question: t('studyTime.question'), answer: t('studyTime.answer') },
    pronunciationAccuracy: {
      question: t('pronunciationAccuracy.question'),
      answer: t('pronunciationAccuracy.answer'),
    },
    checkWriting: { question: t('checkWriting.question'), answer: t('checkWriting.answer') },
    voiceRecordings: {
      question: t('voiceRecordings.question'),
      answer: t('voiceRecordings.answer'),
    },
    payFree: { question: t('payFree.question'), answer: t('payFree.answer') },
    payPlus: {
      question: t('payPlus.question'),
      answer: t('payPlus.answer', { hours: PLANS.plus.soundHoursPerMonth ?? 0 }),
    },
    payCancel: { question: t('payCancel.question'), answer: t('payCancel.answer') },
    payRefund: { question: t('payRefund.question'), answer: t('payRefund.answer') },
    micNeeded: { question: t('micNeeded.question'), answer: t('micNeeded.answer') },
    pronunciationSessions: {
      question: t('pronunciationSessions.question'),
      answer: t('pronunciationSessions.answer'),
    },
    teachOwnStudents: {
      question: t('teachOwnStudents.question'),
      answer: t('teachOwnStudents.answer', {
        startSeats: seatsOf('start'),
        tutorSeats: seatsOf('tutor'),
      }),
    },
    teachLearnerAi: { question: t('teachLearnerAi.question'), answer: t('teachLearnerAi.answer') },
    teachOwnCourse: {
      question: t('teachOwnCourse.question'),
      answer: t('teachOwnCourse.answer', { types: MARKETING_FACTS.exerciseTypes }),
    },
    teachEarlyAccess: {
      question: t('teachEarlyAccess.question'),
      answer: t('teachEarlyAccess.answer'),
    },
  };
  return ids.map((id) => ({ id, ...all[id] }));
}
