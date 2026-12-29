/** Mirrors content-service's PersonalWordResponseDto (plan 75). */
export type PersonalWordStatus = 'pending' | 'resolved';

export interface PersonalWord {
  entryId: string;
  /** The vocabulary item — what an SRS card is keyed by. */
  vocabularyItemId: string;
  targetLanguage: string;
  /** The item's word: the dictionary form when it came from a course. */
  word: string;
  /** The form selected in the text. */
  surfaceForm: string;
  partOfSpeech: string | null;
  translation: string | null;
  status: PersonalWordStatus;
  /** False for a course word, which the student cannot edit. */
  ownWord: boolean;
  contextSentence: string | null;
  source: {
    variantId: string | null;
    paragraphIndex: number | null;
    charStart: number | null;
  } | null;
  /** The unit deck the word joins; null when it lives in «My words» alone. */
  deck: { vocabularyListId: string; title: string } | null;
  createdAt: string;
}

export interface WordLookup {
  surfaceForm: string;
  entry: PersonalWord | null;
  /** A translation here is the one that will be used for the word. */
  catalog: { word: string; partOfSpeech: string | null; translation: string | null } | null;
}

/** Where a word was met — everything the add dialog needs besides the word itself. */
export interface WordCaptureSource {
  targetLanguage: string;
  variantId: string | null;
  paragraphIndex: number | null;
  charStart: number | null;
  contextSentence: string | null;
  /**
   * The course's own item, when the word was opened from it: a phrase («se … ut») can only be
   * added this way (plan 91, 1.8-158).
   */
  vocabularyItemId?: string;
  /** That item's translation, shown when the lookup by form finds nothing. */
  translation?: string;
}

export interface CaptureWordInput {
  targetLanguage: string;
  translationLanguage: string;
  surfaceForm: string;
  translation?: string;
  vocabularyItemId?: string;
  contextSentence?: string;
  sourceVariantId?: string;
  sourceParagraph?: number;
  sourceCharStart?: number;
}
