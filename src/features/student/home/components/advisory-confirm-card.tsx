'use client';

import { Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useMySubmissions } from '@/features/student/submissions/api/use-my-submissions';
import type { MySubmission } from '@/features/student/submissions/types';
import { Link, useRouter } from '@/lib/i18n/navigation';

import { ReminderCard } from './reminder-card';

/** How many works the card names before it leaves the rest to «Мои работы». */
const SHOWN = 3;

/**
 * The works a model has checked and the learner has not rated yet (plan 91, 1.8-91).
 *
 * A learner whose plan has `ai.review_advisory` hands in free-form work that closes at once; a
 * model reads it and suggests a rating, and the learner's confirmation is what reaches memory.
 * This card is where an unconfirmed one is found again. It draws nothing while loading, on a
 * failure, or when nothing waits — a missing reminder costs less than a false one, and the
 * learner without the key never has such work at all.
 */
export function AdvisoryConfirmCard() {
  const t = useTranslations('Student.home.advisory');
  const router = useRouter();
  const { data } = useMySubmissions('self');

  const waiting = waitingForConfirmation(data?.items ?? []);
  if (waiting.length === 0) return null;
  const count = waiting.length;

  return (
    <ReminderCard
      tone="info"
      icon={Sparkles}
      overline={t('overline')}
      cta={t('cta')}
      onCta={() => router.push('/student/submissions?status=self')}
    >
      <div className="flex items-baseline gap-2">
        <span className="text-[30px] leading-none font-extrabold tracking-[-0.02em] text-(--ssz-text-primary)">
          {data?.nextCursor ? `${count}+` : count}
        </span>
        <span className="text-[13px] text-(--ssz-text-secondary)">{t('waiting', { count })}</span>
      </div>
      <ul className="mt-2 flex flex-col gap-1">
        {waiting.slice(0, SHOWN).map((item) => (
          <li key={item.id} className="truncate text-[12.5px]">
            <Link
              href={`/student/exercises/${item.exerciseId}`}
              className="text-(--ssz-text-accent) underline-offset-2 hover:underline"
            >
              {item.exerciseTitle ?? t('untitled')}
            </Link>
          </li>
        ))}
      </ul>
    </ReminderCard>
  );
}

/** `self` rows the model has read, with its suggestion, that the learner has not rated. */
export function waitingForConfirmation(items: MySubmission[]): MySubmission[] {
  return items.filter(
    (item) =>
      item.status === 'self' &&
      item.selfRating === null &&
      item.advisory?.status === 'ready' &&
      item.advisory.suggestedRating !== null,
  );
}
