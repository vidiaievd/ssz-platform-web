'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

import type { UnitContentsResult } from '@/features/learning';
import { Link } from '@/lib/i18n/navigation';

import { useGrammarRuleLinks } from '../hooks/use-grammar-rule-links';
import { useRelatedExerciseIds, useTextGrammar } from '../hooks/use-related-material';
import { relatedExerciseLinks } from '../lib/related-exercise-links';

/**
 * What stands beside a text or a rule (plan 101, step 41a): the grammar a text is there to
 * show, and the exercises written to the material. Nothing at all when there is neither.
 */
export function RelatedMaterial({
  kind,
  materialId,
  contents,
  courseId,
  unitId,
}: {
  kind: 'text' | 'rule';
  materialId: string;
  contents: UnitContentsResult;
  courseId: string;
  unitId: string;
}) {
  const t = useTranslations('Learning.reader.related');
  const grammar = useTextGrammar(kind === 'text' ? materialId : null);
  const exerciseIds = useRelatedExerciseIds(kind, materialId);

  const examples = useMemo(
    () => (grammar.data ?? []).filter((example) => !example.broken && example.title),
    [grammar.data],
  );
  const ruleIds = useMemo(
    () => [...new Set(examples.flatMap((e) => e.rules.map((rule) => rule.ruleId)))].sort(),
    [examples],
  );
  const ruleLinks = useGrammarRuleLinks(courseId, unitId, ruleIds);
  const exercises = relatedExerciseLinks(contents, courseId, new Set(exerciseIds.data ?? []));

  if (examples.length === 0 && exercises.length === 0) return null;

  return (
    <div className="mt-8 flex flex-col gap-3 border-t border-(--ssz-border-default) pt-5 text-sm">
      {examples.length > 0 ? (
        <p>
          <span className="text-(--ssz-text-muted)">{t('inThisText')} </span>
          {examples.map((example, index) => {
            const href = example.rules.map((rule) => ruleLinks.get(rule.ruleId)).find(Boolean);
            return (
              <span key={example.atomId}>
                {index > 0 ? ', ' : null}
                {href ? (
                  <Link href={href} className="font-semibold underline underline-offset-2">
                    {example.title}
                  </Link>
                ) : (
                  <span className="font-semibold">{example.title}</span>
                )}
              </span>
            );
          })}
        </p>
      ) : null}

      {exercises.length > 0 ? (
        <div>
          <p className="mb-1.5 text-(--ssz-text-muted)">{t(`exercises.${kind}`)}</p>
          <ul className="flex flex-col gap-1">
            {exercises.map((exercise, index) => (
              <li key={exercise.href}>
                <Link href={exercise.href} className="font-semibold underline underline-offset-2">
                  {exercise.title || t('task', { n: index + 1 })}
                </Link>
                {exercise.count > 1 ? (
                  <span className="text-(--ssz-text-muted)">
                    {' '}
                    · {t('taskCount', { n: exercise.count })}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
