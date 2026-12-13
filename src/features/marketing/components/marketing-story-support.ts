/**
 * What every story of a site block shares (spec 20 §9, step 3: «each block seen on its own in two
 * themes and two widths»): the 360 × 640 phone of spec 20 §6 as a viewport, and the globals that
 * switch a story to dark or to that phone.
 */
export const MARKETING_STORY_PARAMETERS = {
  layout: 'fullscreen',
  viewport: {
    options: {
      phone360: {
        name: 'Phone 360 × 640',
        styles: { width: '360px', height: '640px' },
        type: 'mobile',
      },
    },
  },
} as const;

export const DARK = { theme: 'dark' } as const;
export const PHONE = { viewport: { value: 'phone360', isRotated: false } } as const;

/** English canon copy (messaging §9) the stories use, so a block is judged with real length. */
export const STORY_COPY = {
  homeHeadline: 'Norwegian for the exam and for work — with every mistake explained',
  homeSubline:
    'B1–B2 courses explained in your language. Pronunciation is reviewed sound by sound, writing before you hand it in, and mistakes come back in review.',
  freeNote: 'The first lessons of every course are free. No card.',
  start: { label: 'Start free', href: '/register/student', signUp: true },
  courses: { label: 'See the courses', href: '/catalogue' },
  writeToUs: { label: 'Write to us', href: '/about#contact' },
} as const;
