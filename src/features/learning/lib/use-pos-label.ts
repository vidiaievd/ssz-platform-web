import { useTranslations } from 'next-intl';

import type { PartOfSpeech } from '../components/glossary-popover';

/** Glossary tag → key of `Learning.reader.vocab.pos` (the reader's own word-list names). */
const TAG_TO_KEY: Record<PartOfSpeech, 'noun' | 'verb' | 'adjective' | 'adverb' | 'preposition' | 'conjunction' | 'other'> = {
  noun: 'noun',
  verb: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  prep: 'preposition',
  conj: 'conjunction',
  other: 'other',
};

/**
 * The part-of-speech badge of the word card and the glossary popover in the reader's language.
 * The tag itself (`noun`, `adj`) was printed and showed English to everyone (plan 91, finding 1.8-12).
 */
export function usePosLabel() {
  const t = useTranslations('Learning.reader.vocab.pos');
  return (tag: PartOfSpeech) => t(TAG_TO_KEY[tag]);
}
