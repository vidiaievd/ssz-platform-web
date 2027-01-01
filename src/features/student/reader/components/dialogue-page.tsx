'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { Languages, Loader2, Pause, Play, Volume2, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  AudioPlayer,
  buildGlossaryIndex,
  ErrorState,
  LearningSkeleton,
  LessonProse,
  useWordAudio,
  type AudioPlayerHandle,
} from '@/features/learning';
import { useLessonReader, useUnitVocabularyItems } from '@/features/content';
import type { LessonReaderGlossaryEntry, LessonReaderParagraph } from '@/features/content/types';
import { useMediaAsset } from '@/features/media';
import {
  AddToMyWordsButton,
  CAPTURE_PARAGRAPH_ATTR,
  WordCaptureProvider,
  WordContextMenu,
} from '@/features/my-words';
import { useMyStudentProfile } from '@/features/profile';
import { useWavePlayer } from '@/features/student/pronunciation-trainer';
import { findAudioNarration, isShownOutsideProse } from '@/lib/content/lesson-media-tokens';
import { cn } from '@/lib/utils';

import { parseDialogueLine, type DialogueLine, type LineSegment } from '../lib/dialogue-line';
import { WaveDivider } from './wave-divider';

export interface DialoguePageProps {
  lessonId: string;
  /** The unit's word list — where a lesson word's recording comes from. */
  vocabularyListId?: string | undefined;
  targetLanguage: string;
  unitPosition: number;
  courseTitle: string;
  cefrLevel: string;
}

/** Played after the line's last sound, so its end is not clipped; never into the next line. */
const TAIL_MS = 120;

/** Module-level so the prose does not re-render on an identity change alone. */
const EMPTY_GLOSSARY = buildGlossaryIndex([]);

/** The narrator's words («Ingrid sover.»): told apart from what is said. */
const REMARK = 'italic [&_p]:text-(--ssz-text-muted)';

const SPEAKER_HUES = [
  '--ssz-type-vocab',
  '--ssz-type-audio',
  '--ssz-type-grammar',
  '--ssz-type-video',
  '--ssz-type-exercise',
];

function speakerHue(speaker: string): string {
  let hash = 0;
  for (const char of speaker) hash = (hash * 31 + char.charCodeAt(0)) % 1_000_003;
  return `var(${SPEAKER_HUES[hash % SPEAKER_HUES.length]})`;
}

type TimedParagraph = LessonReaderParagraph & { startMs: number; endMs: number };

const isTimed = (p: LessonReaderParagraph): p is TimedParagraph =>
  typeof p.startMs === 'number' && typeof p.endMs === 'number' && p.endMs > p.startMs;

/** The timed line at `ms` of the recording: the last one begun, pauses after it included. */
function lineAt(paragraphs: readonly LessonReaderParagraph[], ms: number): number | null {
  let found: number | null = null;
  paragraphs.forEach((p, i) => {
    if (isTimed(p) && p.startMs <= ms) found = i;
  });
  return found;
}

/**
 * A conversation to understand by ear (platform plan 107), laid out as in a textbook, the lesson's
 * words underlined. At the right edge of every line stand its two buttons, always in the same
 * place: ▷ plays the line alone, 文A opens its translation under it. What stands before the
 * recording's token is the task; a rule parts it from the dialogue. Remarks are italic and muted.
 * No reading modes, no colours following the recording, no pronunciation marks.
 */
export function DialoguePage({
  lessonId,
  vocabularyListId,
  targetLanguage,
  unitPosition,
  courseTitle,
  cefrLevel,
}: DialoguePageProps) {
  const t = useTranslations('Learning.reader.text.page');
  const tContent = useTranslations('Content');

  const profile = useMyStudentProfile();
  const nativeLanguage = profile.data?.nativeLanguage ?? undefined;
  const profileReady = !profile.isLoading && !!nativeLanguage;
  const reader = useLessonReader(lessonId, nativeLanguage ?? '', cefrLevel, profileReady);
  const vocabulary = useUnitVocabularyItems(vocabularyListId ?? '', !!vocabularyListId);

  if (profile.isLoading || (profileReady && reader.isLoading)) {
    return <LearningSkeleton variant="card" rows={4} />;
  }

  if (profile.isError || reader.isError) {
    return (
      <ErrorState
        onRetry={() => {
          profile.refetch();
          if (profileReady) reader.refetch();
        }}
      />
    );
  }

  if (!reader.data) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 rounded-2xl border border-(--ssz-border-default) bg-surface px-6 py-16 text-center">
        <p className="text-lg font-medium text-(--ssz-text-primary)">{t('emptyTitle')}</p>
        <p className="text-sm text-(--ssz-text-muted)">{t('emptyBody')}</p>
      </div>
    );
  }

  const audioByItem = new Map(
    (vocabulary.data ?? []).map((item) => [item.id, item.audioMediaId ?? undefined]),
  );

  return (
    <WordCaptureProvider targetLanguage={targetLanguage} variantId={reader.data.variantId}>
      <article>
        <div className="mb-1.5 text-[11px] font-bold tracking-wider text-(--ssz-color-primary-600) dark:text-(--ssz-text-accent) uppercase">
          {t('eyebrow', {
            unit: unitPosition,
            course: courseTitle,
            type: tContent('materialType.dialogue'),
          })}
        </div>
        <h1 className="font-reading mb-6 text-[29px] leading-[1.15] font-semibold tracking-tight text-(--ssz-text-primary)">
          {reader.data.displayTitle || reader.data.title}
        </h1>
        <Lines
          paragraphs={reader.data.paragraphs ?? []}
          glossary={reader.data.glossary}
          mediaId={findAudioNarration(reader.data.bodyMarkdown ?? '')?.mediaId}
          audioByItem={audioByItem}
          lang={targetLanguage}
        />
      </article>
    </WordCaptureProvider>
  );
}

interface LinesProps {
  paragraphs: LessonReaderParagraph[];
  glossary: LessonReaderGlossaryEntry[];
  mediaId: string | undefined;
  audioByItem: ReadonlyMap<string, string | undefined>;
  lang: string;
}

function Lines({ paragraphs, glossary, mediaId, audioByItem, lang }: LinesProps) {
  const asset = useMediaAsset(mediaId);
  const url = asset.data?.url;

  const entries = useMemo(() => new Map(glossary.map((e) => [e.id, e])), [glossary]);
  const lines = useMemo(
    () => paragraphs.map((p) => parseDialogueLine(p.target, p.words ?? [])),
    [paragraphs],
  );

  // -1 without a recording: then nothing tells the task from the dialogue.
  const recordingAt = paragraphs.findIndex((p) => findAudioNarration(p.target) !== null);
  const hasTask = paragraphs.some((p, i) => i < recordingAt && !isShownOutsideProse(p.target, i));

  const bar = useRef<AudioPlayerHandle>(null);
  const [whole, setWhole] = useState({ playing: false, current: 0, speed: 1 });
  const wasPlaying = useRef(false);
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const { key: waveKey, loading: waveLoading, play, stop } = useWavePlayer();

  const onProgress = useCallback(
    (next: { playing: boolean; current: number; speed: number }) => {
      // The lesson's player started: a line sounding alone gives way. Only the start counts —
      // moving the player before a line is played reports the old state once more.
      if (next.playing && !wasPlaying.current) stop();
      wasPlaying.current = next.playing;
      setWhole({ playing: next.playing, current: next.current, speed: next.speed });
    },
    [stop],
  );

  const alone = waveKey === null ? null : Number(waveKey);
  const current = alone ?? (whole.playing ? lineAt(paragraphs, whole.current * 1000) : null);

  function toggleLine(index: number) {
    const paragraph = paragraphs[index];
    if (!url || !paragraph || !isTimed(paragraph)) return;
    if (index === current) {
      if (alone === null) bar.current?.pause();
      else stop();
      return;
    }
    bar.current?.pause();
    bar.current?.seekTo(paragraph.startMs / 1000);
    const next = paragraphs.slice(index + 1).find(isTimed);
    play({
      key: String(index),
      url,
      fromMs: paragraph.startMs,
      toMs: Math.max(
        paragraph.endMs,
        Math.min(paragraph.endMs + TAIL_MS, next?.startMs ?? Number.POSITIVE_INFINITY),
      ),
      speed: whole.speed,
      onEnd: () => bar.current?.seekTo(paragraph.endMs / 1000),
    });
  }

  function toggleTranslation(index: number) {
    setOpened((prev) => {
      const next = new Set(prev);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  }

  return (
    <>
      {mediaId && <AudioPlayer ref={bar} src={url} onProgress={onProgress} className="mb-6" />}
      <WordContextMenu lang={lang}>
        <div className="flex flex-col gap-2.5">
          {paragraphs.map((paragraph, i) => {
            if (isShownOutsideProse(paragraph.target, i)) {
              return hasTask && i === recordingAt ? <WaveDivider key={i} /> : null;
            }
            const line = lines[i];
            if (!line) {
              return (
                <LessonProse
                  key={i}
                  text={paragraph.target}
                  glossary={EMPTY_GLOSSARY}
                  authoredVocabulary
                  className={i < recordingAt ? undefined : REMARK}
                />
              );
            }
            return (
              <Line
                key={i}
                index={i}
                line={line}
                translation={paragraph.translation}
                entries={entries}
                audioByItem={audioByItem}
                lang={lang}
                play={
                  url && isTimed(paragraph)
                    ? {
                        on: current === i,
                        loading: alone === i && waveLoading,
                        toggle: () => toggleLine(i),
                      }
                    : null
                }
                translationOpen={opened.has(i)}
                onToggleTranslation={() => toggleTranslation(i)}
              />
            );
          })}
        </div>
      </WordContextMenu>
    </>
  );
}

interface LineProps {
  index: number;
  line: DialogueLine;
  translation: string | null;
  entries: ReadonlyMap<string, LessonReaderGlossaryEntry>;
  audioByItem: ReadonlyMap<string, string | undefined>;
  lang: string;
  /** Null for a line without its time in the recording. */
  play: { on: boolean; loading: boolean; toggle: () => void } | null;
  translationOpen: boolean;
  onToggleTranslation: () => void;
}

function Line({
  index,
  line,
  translation,
  entries,
  audioByItem,
  lang,
  play,
  translationOpen,
  onToggleTranslation,
}: LineProps) {
  const t = useTranslations('Learning.reader.dialogue');

  return (
    // A short line stands far from its buttons on a wide page: the row under the pointer is lit.
    <div className="-mx-2 rounded-lg px-2 py-0.5 hover:bg-subtle">
      <div className="flex items-start gap-3">
        <p className="font-reading m-0 min-w-0 flex-1 pt-0.5 leading-7 text-(--ssz-text-primary)">
          <span className="font-bold" style={{ color: speakerHue(line.speaker) }}>
            {line.speaker}:{' '}
          </span>
          <span lang={lang} {...{ [CAPTURE_PARAGRAPH_ATTR]: index }}>
            {line.segments.map((segment) => {
              const entry = segment.itemId === null ? undefined : entries.get(segment.itemId);
              return entry ? (
                <LessonWord
                  key={segment.start}
                  segment={segment}
                  entry={entry}
                  audioMediaId={audioByItem.get(entry.id)}
                  lang={lang}
                  sentence={line.text}
                />
              ) : (
                <span key={segment.start} className={markClass(segment)}>
                  {segment.text}
                </span>
              );
            })}
          </span>
        </p>
        {/* Both places are kept, so the buttons of all lines stand under one another. */}
        <div className="flex w-18 shrink-0 justify-end gap-2">
          {play && (
            <LineButton
              icon={play.loading ? Loader2 : play.on ? Pause : Play}
              title={play.on ? t('pause') : t('play')}
              lineText={line.text}
              active={play.on}
              spinning={play.loading}
              onClick={play.toggle}
            />
          )}
          {translation ? (
            <LineButton
              icon={Languages}
              title={t('translation')}
              lineText={line.text}
              active={translationOpen}
              expanded={translationOpen}
              onClick={onToggleTranslation}
            />
          ) : (
            <span className="size-8" />
          )}
        </div>
      </div>
      {translation && translationOpen && (
        <p className="m-0 mt-0.5 text-[15px] text-(--ssz-text-muted)">{translation}</p>
      )}
    </div>
  );
}

/** One of a line's two buttons: outlined, coloured while it is on. */
function LineButton({
  icon: Icon,
  title,
  lineText,
  active,
  spinning = false,
  expanded,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  lineText: string;
  active: boolean;
  spinning?: boolean;
  expanded?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={`${title}: ${lineText}`}
      aria-expanded={expanded}
      className={cn(
        'flex size-8 items-center justify-center rounded-lg border bg-surface',
        'focus-visible:ring-2 focus-visible:ring-(--ssz-border-focus) focus-visible:outline-none',
        active
          ? 'border-(--ssz-color-primary-500) text-(--ssz-text-accent)'
          : 'border-(--ssz-border-strong) text-(--ssz-text-muted) hover:text-(--ssz-text-primary)',
      )}
    >
      <Icon size={15} className={cn(spinning && 'animate-spin')} aria-hidden="true" />
    </button>
  );
}

const markClass = (segment: LineSegment) =>
  cn(segment.marks.includes('strong') && 'font-bold', segment.marks.includes('em') && 'italic');

/** A lesson word of a line: its card. Either piece of a split phrase opens the same one. */
function LessonWord({
  segment,
  entry,
  audioMediaId,
  lang,
  sentence,
}: {
  segment: LineSegment;
  entry: LessonReaderGlossaryEntry;
  audioMediaId: string | undefined;
  lang: string;
  sentence: string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'cursor-pointer underline underline-offset-4 data-[state=open]:bg-(--ssz-color-primary-50)',
            markClass(segment),
          )}
        >
          {segment.text}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3">
        <WordCard entry={entry} audioMediaId={audioMediaId} lang={lang} sentence={sentence} />
      </PopoverContent>
    </Popover>
  );
}

/** Mounted only when the card opens, so the recording is asked for on the learner's intent. */
function WordCard({
  entry,
  audioMediaId,
  lang,
  sentence,
}: {
  entry: LessonReaderGlossaryEntry;
  audioMediaId: string | undefined;
  lang: string;
  sentence: string;
}) {
  const t = useTranslations('Learning.reader.dialogue');
  const { play, pending } = useWordAudio(entry.word, audioMediaId, lang);
  const translation = entry.translation?.text;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-2">
        <p
          lang={lang}
          className="font-reading m-0 min-w-0 flex-1 text-lg font-semibold text-(--ssz-text-primary)"
        >
          {entry.word}
        </p>
        <button
          type="button"
          onClick={play}
          aria-label={t('listenWord')}
          aria-busy={pending}
          className="flex size-7 shrink-0 items-center justify-center rounded-full text-(--ssz-text-muted) hover:bg-subtle"
        >
          {pending ? (
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <Volume2 size={14} aria-hidden="true" />
          )}
        </button>
      </div>
      {translation && (
        <p className="m-0 text-sm font-semibold text-(--ssz-text-primary)">{translation}</p>
      )}
      {entry.translation?.definition && (
        <p className="m-0 text-xs text-(--ssz-text-muted)">{entry.translation.definition}</p>
      )}
      {/* The item's own form: a piece of a phrase («ser») is another word. */}
      <AddToMyWordsButton
        surfaceForm={entry.word}
        contextSentence={sentence}
        vocabularyItemId={entry.id}
        {...(translation ? { translation } : {})}
      />
    </div>
  );
}
