// What the AI screens of the public site show (platform plan 108, session D3). The screens are the
// real interface; the answers a model or a speech service would give are handed to the browser
// here, so no paid call is made and a re-shoot gives the same picture. The voices are synthesized
// by the stand's local piper.

const PIPER = process.env.PIPER ?? 'http://localhost:5000';
const VOICE = 'no_NO-nvcc-medium';
const MOCK = '/mock-shot';

// --- Synthesized audio -------------------------------------------------------------------------

export async function synthesize(text, lengthScale = 1.3) {
  const res = await fetch(`${PIPER}/synthesize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice: VOICE, length_scale: lengthScale }),
  });
  if (!res.ok) throw new Error(`piper → ${res.status}`);
  return trim(Buffer.from(await res.arrayBuffer()));
}

/** Cuts the silence around a 16-bit mono WAV and answers what a waveform needs. */
function trim(wav) {
  const rate = wav.readUInt32LE(24);
  const at = wav.indexOf('data') + 8;
  const pcm = new Int16Array(wav.buffer.slice(wav.byteOffset + at, wav.byteOffset + wav.length));
  const loud = (v) => Math.abs(v) > 600;
  const from = Math.max(0, pcm.findIndex(loud) - Math.round(rate * 0.05));
  const to = Math.min(pcm.length, pcm.findLastIndex(loud) + Math.round(rate * 0.08));
  const samples = pcm.subarray(from, to);
  const header = Buffer.from(wav.subarray(0, at));
  header.writeUInt32LE(at - 8 + samples.length * 2, 4);
  header.writeUInt32LE(samples.length * 2, at - 4);
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.length * 2);
  return {
    wav: Buffer.concat([header, data]),
    durationMs: Math.round((samples.length / rate) * 1000),
    levels: (count) => {
      const size = Math.floor(samples.length / count);
      const rms = Array.from(
        { length: count },
        (_, i) => Math.hypot(...samples.subarray(i * size, (i + 1) * size)) / Math.sqrt(size || 1),
      );
      const top = Math.max(...rms);
      return rms.map((v) => Math.round((v / top) * 1000) / 1000);
    },
  };
}

// --- The pronunciation session -----------------------------------------------------------------

const ATTEMPT = '00000000-0000-4000-8000-000000000108';
const ASSET = '00000000-0000-4000-8000-000000000109';
const WORD = 'kjøpe';

const session = (takes, fails) => ({
  attemptId: ATTEMPT,
  resumed: false,
  expiresAt: null,
  language: 'nb',
  basis: 'record',
  phase: 'drill',
  doneReason: null,
  takes,
  maxTakes: 40,
  takeIndex: takes,
  sounds: [
    { atomId: 'nb:kj', family: 'kjsj', status: 'open' },
    { atomId: 'nb:y', family: 'vowel', status: 'pending' },
    { atomId: 'nb:tone', family: 'tone', status: 'pending' },
  ],
  diagnostic: null,
  step: {
    phase: 'drill',
    atomId: 'nb:kj',
    family: 'kjsj',
    elementIndex: 0,
    element: { kind: 'word', word: WORD },
    say: WORD,
    sentence: WORD,
    framed: false,
    fails,
  },
});

/** Where each sound of the word lies, as shares of the word's length. */
const SOUNDS = [
  ['ç', 0, 0.3, 'nb:kj'],
  ['øː', 0.3, 0.38],
  ['p', 0.68, 0.16],
  ['ə', 0.84, 0.16],
];
const timed = (durationMs, fromMs = 0) =>
  SOUNDS.map(([symbol, start, length, atomRef]) => ({
    symbol,
    startMs: fromMs + Math.round(start * durationMs),
    durationMs: Math.round(length * durationMs),
    syllable: start < 0.68 ? 0 : 1,
    ...(atomRef && { atomRef }),
  }));

const FEEDBACK = {
  en: {
    summary: 'The first sound came out as «sj». The vowel and the rest of the word are good.',
    explanation:
      'You said «sj» where «kj» belongs. For «kj», raise the middle of your tongue towards the roof of the mouth, keep the tip down behind the lower teeth and let the air hiss softly. Do not round your lips.',
  },
  nb: {
    summary: 'Den første lyden ble til «sj». Vokalen og resten av ordet er bra.',
    explanation:
      'Du sa «sj» der det skal være «kj». Løft midten av tungen mot ganen, hold tungespissen nede bak tennene i underkjeven, og la luften suse lett. Ikke rund leppene.',
  },
};

/**
 * @param page a page of the learner, already with a microphone
 * @param model the word alone; @param take the learner's saying of it
 * @param instruction the catalogue's own card of the sound
 */
export async function mockSoundSession(page, { locale, model, take, instruction }) {
  const json = (body) => (route) => route.fulfill({ json: body });
  await page.route(`**${MOCK}/model.wav`, (route) =>
    route.fulfill({ contentType: 'audio/wav', body: model.wav }),
  );
  await page.route(`**${MOCK}/put`, (route) => route.fulfill({ status: 200 }));

  await page.route('**/api/sound-sessions', json({ ...session(6, 0), budget: null }));
  await page.route('**/api/sound-sessions/*/items*', (route) =>
    route.fulfill({
      json: {
        session: session(6, 0),
        clips: [{ word: WORD, url: `${MOCK}/model.wav`, mimeType: 'audio/wav' }],
        instruction,
      },
    }),
  );
  await page.route(
    '**/api/sound-sessions/*/words/*/reference*',
    json({
      status: 'ok',
      word: WORD,
      clipUrl: `${MOCK}/model.wav`,
      durationMs: model.durationMs,
      peaks: model.levels(100),
      sounds: timed(model.durationMs),
      tone: null,
    }),
  );

  const text = FEEDBACK[locale];
  const levels = take.levels(Math.ceil(take.durationMs / 10));
  await page.route(
    '**/api/sound-sessions/*/takes',
    json({
      outcome: 'judged',
      reason: null,
      verdict: { measured: true, passed: false, key: 'KJ:major', unmeasured: null },
      feedback: {
        summary: text.summary,
        items: [
          {
            kind: 'pronunciation',
            original: WORD,
            suggestion: null,
            explanation: text.explanation,
            severity: 'major',
            atomRef: { atomType: 'sound', atomId: 'nb:kj' },
          },
        ],
        words: [
          {
            text: WORD,
            passageIndex: 0,
            accuracy: 62,
            startMs: 0,
            endMs: take.durationMs,
            phonemes: timed(take.durationMs).map((s, i) => ({
              ...s,
              accuracy: [31, 94, 90, 87][i],
            })),
          },
        ],
      },
      envelope: { stepMs: 10, levels },
      toneme: null,
      events: [{ kind: 'retry', atomId: 'nb:kj' }],
      session: session(7, 1),
    }),
  );

  const asset = {
    id: ASSET,
    status: 'READY',
    url: `${MOCK}/model.wav`,
    mimeType: 'audio/webm',
    sizeBytes: 20_000,
    originalFilename: 'take.webm',
    createdAt: new Date().toISOString(),
    durationMs: take.durationMs,
    peaks: take.levels(100),
  };
  await page.route(
    '**/api/media/uploads/request',
    json({ assetId: ASSET, uploadUrl: `${MOCK}/put` }),
  );
  await page.route('**/api/media/uploads/*/finalize', (route) => route.fulfill({ status: 204 }));
  await page.route('**/api/media/assets/*', json(asset));
}

// --- A text read aloud, checked by the machine -------------------------------------------------

const READ_ATTEMPT = '00000000-0000-4000-8000-000000000110';
const READ_EXERCISE = '00000000-0000-4000-8000-000000000111';

const PASSAGE =
  'Jeg har jobbet som utvikler i fem år. Nå søker jeg en jobb i et norsk team, fordi jeg vil bruke språket hver dag. Jeg liker å kjøpe kaffe til kollegene på mandager.';
/** Words the machine did not hear as written: index → what it heard, or null for a missed one. */
const SLIPS = { 4: 'utvikle', 21: null, 27: 'sjøpe' };

const ops = PASSAGE.split(' ').map((word, i) => {
  if (!(i in SLIPS)) return { k: 'read', i, n: 1, heard: word, focus: false };
  const heard = SLIPS[i];
  return heard === null
    ? { k: 'missed', i, expected: word, focus: false }
    : { k: 'misread', i, expected: word, heard, focus: false };
});
const total = ops.length;
const read = ops.filter((op) => op.k === 'read').length;

const READING_TEXT = {
  en: {
    course: 'Norwegian at work: IT',
    lesson: '1A · The job ad',
    exercise: 'Read your introduction aloud',
    summary: 'Clear reading at an even pace. Three words are worth another try.',
    remark:
      '«kjøpe» began with «sj». For «kj», raise the middle of the tongue and keep the lips flat.',
  },
  nb: {
    course: 'Norsk på jobb: IT',
    lesson: '1A · Stillingsannonsen',
    exercise: 'Les presentasjonen din høyt',
    summary: 'Tydelig lesing i jevnt tempo. Tre ord kan du prøve en gang til.',
    remark: '«kjøpe» begynte med «sj». Løft midten av tungen på «kj», og ikke rund leppene.',
  },
};

/** What the row of the work is called, to open it. */
export const READING_TITLE = {
  en: READING_TEXT.en.exercise,
  nb: READING_TEXT.nb.exercise,
};

export async function mockReadingReview(page, { locale }) {
  const text = READING_TEXT[locale];
  const at = '2026-12-30T17:20:00.000Z';
  await page.route('**/api/student/submissions*', (route) =>
    route.fulfill({
      json: {
        summary: { pending: 0, returned: 0, partial: false },
        nextCursor: null,
        items: [
          {
            id: READ_ATTEMPT,
            exerciseId: READ_EXERCISE,
            exerciseType: 'read_aloud',
            targetLanguage: 'nb',
            exerciseTitle: text.exercise,
            course: text.course,
            lesson: text.lesson,
            containerId: null,
            submittedAt: at,
            status: 'approved',
            attemptNo: 1,
            expectedResponseBy: null,
            decision: {
              verdict: 'approved',
              by: 'ai',
              teacherId: null,
              teacherName: null,
              at,
              comment: text.summary,
            },
            reader: 'ai',
            provisional: null,
            aiFirst: false,
            canResubmit: false,
            selfRating: null,
            advisory: null,
          },
        ],
      },
    }),
  );
  await page.route(
    `**/api/exercises/${READ_EXERCISE}/attempts/${READ_ATTEMPT}/ai-review`,
    (route) =>
      route.fulfill({
        json: {
          outcome: 'approved',
          items: [
            {
              itemId: 'p1',
              sentenceIndex: 0,
              aspect: 'pronunciation',
              fragment: 'kjøpe',
              comment: text.remark,
              suggestion: null,
              wordIndex: 0,
              soundAtomId: 'nb:kj',
            },
          ],
          summary: text.summary,
          marks: null,
          reading: {
            passPercent: 80,
            carriedItemIds: [],
            prompts: [
              {
                itemId: 'p1',
                transcript: ops
                  .filter((op) => op.k !== 'missed')
                  .map((op) => op.heard)
                  .join(' '),
                ops,
                total,
                read,
                percent: Math.floor((read / total) * 100),
                passed: true,
                wordsPerMinute: 96,
                pronunciation: {
                  accuracy: 84,
                  fluency: 88,
                  completeness: 97,
                  prosody: null,
                  words: [
                    {
                      text: 'kjøpe',
                      accuracy: 52,
                      error: 'mispronunciation',
                      phonemes: SOUNDS.map(([symbol], i) => ({
                        symbol,
                        accuracy: [31, 94, 90, 87][i],
                      })),
                    },
                  ],
                },
              },
            ],
          },
          reviewedAt: at,
          disputedAt: null,
        },
      }),
  );
}

// --- «Check» before hand-in --------------------------------------------------------------------

export const PRECHECK_DRAFT =
  'I Norge er det vanlig å sende CV og søknad på nett. I hjemlandet mitt folk ofte får jobb gjennom kjente. Intervjuet i Norge er mer uformell, og man kan stille mange spørsmål. I tillegg er det viktig å ha kjennskap til firmaet og vise at man trives i et smidig team.\n\nNår man skriver søknaden, bør man strukturere den godt og fortelle kort om ferdighetene sine. Etter intervjuet kan man be om tilbakemelding, selv om man ikke får jobben.\n\nDet vanskeligste for meg er å snakke om lønn, fordi jeg er ikke vant til det. Hjemme snakker man sjelden om penger på et intervju, og hjemmekontor er ikke så vanlig. Mitt råd er å være direkte, men høflig. For eksempel kan man si: «Jeg lurte på om det er mulig å ha hjemmekontor en dag i uken?»';

const remark = (original, suggestion, explanation) => ({
  kind: 'grammar',
  original,
  suggestion,
  explanation,
  severity: 'major',
});

const PRECHECK = {
  en: {
    summary: 'A clear text with all the points and a good polite example. Three places to look at.',
    items: [
      remark(
        'folk ofte får jobb',
        'får folk ofte jobb',
        'The sentence starts with «I hjemlandet mitt», so the verb comes next, before the subject.',
      ),
      remark(
        'mer uformell',
        'mer uformelt',
        '«Intervju» is a neuter noun (et intervju), so the adjective takes -t.',
      ),
      remark(
        'fordi jeg er ikke vant',
        'fordi jeg ikke er vant',
        'In a subordinate clause after «fordi», «ikke» stands before the verb.',
      ),
    ],
  },
  nb: {
    summary: 'En tydelig tekst med alle punktene og et godt, høflig eksempel. Tre steder å se på.',
    items: [
      remark(
        'folk ofte får jobb',
        'får folk ofte jobb',
        'Setningen begynner med «I hjemlandet mitt», så verbet kommer før subjektet.',
      ),
      remark(
        'mer uformell',
        'mer uformelt',
        '«Intervju» er intetkjønn (et intervju), så adjektivet får -t.',
      ),
      remark(
        'fordi jeg er ikke vant',
        'fordi jeg ikke er vant',
        'I en leddsetning etter «fordi» står «ikke» foran verbet.',
      ),
    ],
  },
};

export async function mockPrecheck(page, { locale }) {
  await page.route('**/api/exercises/*/attempts/*/check', (route) =>
    route.fulfill({
      json: {
        courseId: null,
        selfCheck: null,
        ai: { status: 'ok' },
        feedback: { ...PRECHECK[locale], words: [] },
        reading: null,
        remaining: { exercise: 2, learnerChecksApprox: null },
      },
    }),
  );
}

// --- The model's draft in the teacher's queue --------------------------------------------------

const DRAFT = {
  en: {
    task: 'Write a short profile for your CV (40–60 words).',
    summary:
      'A short, friendly profile: experience, what you like doing and what you are aiming for are all there. One word order point to look at.',
    comment: 'In the clause after «at», the adverb «snart» stands before the verb «kan».',
    reason: ['All the points of the task are covered.', 'Mostly correct; one word order slip.'],
  },
  nb: {
    task: 'Skriv en kort profiltekst til CV-en (40–60 ord).',
    summary:
      'En kort og vennlig profiltekst: erfaring, hva du liker og hva du ønsker er med. Ett punkt om ordstilling.',
    comment: 'I leddsetningen etter «at» står adverbet «snart» foran verbet «kan».',
    reason: ['Alle punktene i oppgaven er med.', 'Stort sett riktig; én feil i ordstillingen.'],
  },
};

/** The submission as the stand has it, with a model's draft laid on it. */
export async function mockReviewDraft(page, { locale }) {
  const text = DRAFT[locale];
  await page.route(/\/api\/review\/submissions\/[0-9a-f-]{36}\?/, async (route) => {
    const response = await route.fetch();
    const submission = await response.json();
    const criteria = submission.rubric?.criteria ?? [];
    await route.fulfill({
      response,
      json: {
        ...submission,
        // The title is the course's own, in Russian; no screen of the site shows Russian (OQ-229).
        exercise: { ...submission.exercise, title: text.task },
        aiDraft: {
          status: 'ready',
          summary: text.summary,
          items: [
            {
              itemId: 'text',
              sentenceIndex: 0,
              aspect: 'order',
              fragment: 'at jeg kan snart bruke det',
              suggestion: 'at jeg snart kan bruke det',
              comment: text.comment,
            },
          ],
          marks: criteria.slice(0, 2).map((criterion, i) => ({
            criterionId: criterion.id,
            mark: i ? 2 : 3,
            reason: text.reason[i],
          })),
          reading: null,
          modelId: null,
          promptVersion: null,
          createdAt: '2027-01-01T09:00:00.000Z',
        },
      },
    });
  });
}
