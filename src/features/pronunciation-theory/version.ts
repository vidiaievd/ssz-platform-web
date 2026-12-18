// Written by pronunciation-theory/scripts/build.py — do not edit by hand.
// The pages live at /pronunciation-theory/<version>/<locale>.html; a new build is a new path.
export const PRONUNCIATION_THEORY_VERSION = 'fa3bdec716';
export const PRONUNCIATION_THEORY_LOCALES = ['ru', 'uk', 'nb', 'en'] as const;
export const PRONUNCIATION_THEORY_TABS = [
  'vokaler',
  'trykklett',
  'diftonger',
  'konsonanter',
  'kjente',
  'lesing',
  'tonemer',
] as const;
/** Which tab explains a sound atom (src/atoms.json). */
export const PRONUNCIATION_THEORY_ATOM_TABS: Record<
  string,
  (typeof PRONUNCIATION_THEORY_TABS)[number]
> = {
  'nb:ae': 'vokaler',
  'nb:h': 'konsonanter',
  'nb:kj': 'konsonanter',
  'nb:l': 'kjente',
  'nb:oe': 'vokaler',
  'nb:r': 'kjente',
  'nb:retroflex': 'konsonanter',
  'nb:schwa': 'trykklett',
  'nb:sj': 'konsonanter',
  'nb:tone': 'tonemer',
  'nb:uu': 'vokaler',
  'nb:vowel_length': 'vokaler',
  'nb:y': 'vokaler',
};
/** The page title and tab names of each language (src/strings/<locale>.json). */
export const PRONUNCIATION_THEORY_NAMES = {
  ru: {
    title: 'Теория произношения',
    tabs: {
      vokaler: 'Гласные',
      trykklett: 'Безударные слоги',
      diftonger: 'Дифтонги',
      konsonanter: 'Новые согласные',
      kjente: 'Знакомые согласные',
      lesing: 'Чтение',
      tonemer: 'Тонемы',
    },
  },
  uk: {
    title: 'Теорія вимови',
    tabs: {
      vokaler: 'Голосні',
      trykklett: 'Ненаголошені склади',
      diftonger: 'Дифтонги',
      konsonanter: 'Нові приголосні',
      kjente: 'Знайомі приголосні',
      lesing: 'Читання',
      tonemer: 'Тонеми',
    },
  },
  nb: {
    title: 'Uttaleteori',
    tabs: {
      vokaler: 'Vokaler',
      trykklett: 'Trykklette stavelser',
      diftonger: 'Diftonger',
      konsonanter: 'Nye konsonanter',
      kjente: 'Kjente konsonanter',
      lesing: 'Lesing',
      tonemer: 'Tonemer',
    },
  },
  en: {
    title: 'Pronunciation theory',
    tabs: {
      vokaler: 'Vowels',
      trykklett: 'Unstressed syllables',
      diftonger: 'Diphthongs',
      konsonanter: 'New consonants',
      kjente: 'Familiar consonants',
      lesing: 'Reading',
      tonemer: 'Tonemes',
    },
  },
} as const;
