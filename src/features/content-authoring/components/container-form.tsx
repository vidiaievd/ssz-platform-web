'use client';

import { useTransition } from 'react';
import { useForm, useController } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field, Input, Textarea } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useRouter } from '@/lib/i18n/navigation';
import type { Container } from '@/features/content/types';
import { wsHref } from '@/features/workspaces/lib/href';
import { useWorkspaceRef } from '@/features/workspaces/lib/use-workspace-ref';

import {
  containerFormSchema,
  containerTypes,
  difficultyLevels,
  visibilities,
  accessTiers,
  gatingModes,
  type ContainerFormValues,
} from '../schemas/container';
import { createContainerAction, updateContainerAction } from '../actions/container';
import { BaseLanguageField } from './base-language-field';
import { MaintenanceStatusField } from './maintenance-status-field';
import { useExplanationLanguageOptions, useLanguageOptions } from '../hooks/use-language-options';
import { authoringKeys } from '../api/keys';
import { useErrorMessage } from '@/lib/errors/use-error-message';

type ContainerFormProps = { mode: 'create' } | { mode: 'edit'; container: Container };

export function ContainerForm(props: ContainerFormProps) {
  const t = useTranslations('Authoring');
  const tErrors = useErrorMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const workspaceId = useWorkspaceRef();
  const [isPending, startTransition] = useTransition();
  const languageOptions = useLanguageOptions();
  const { defaultCode: defaultBaseLanguage } = useExplanationLanguageOptions();

  const container = props.mode === 'edit' ? props.container : undefined;

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<ContainerFormValues>({
    resolver: zodResolver(containerFormSchema),
    defaultValues: container
      ? {
          title: container.title,
          description: container.description ?? '',
          containerType: container.containerType,
          targetLanguage: container.targetLanguage as ContainerFormValues['targetLanguage'],
          baseLanguage: (container.baseLanguage ??
            defaultBaseLanguage) as ContainerFormValues['baseLanguage'],
          difficultyLevel: container.difficultyLevel,
          visibility: container.visibility,
          accessTier: container.accessTier,
          gatingMode: container.gatingMode ?? 'open',
        }
      : {
          title: '',
          description: '',
          containerType: 'course',
          baseLanguage: defaultBaseLanguage,
          difficultyLevel: 'A1',
          visibility: 'public',
          accessTier: 'public_free',
          gatingMode: 'open',
        },
  });

  const languageCtrl = useController({ name: 'targetLanguage', control });
  const typeCtrl = useController({ name: 'containerType', control });
  const baseLanguageCtrl = useController({ name: 'baseLanguage', control });
  const levelCtrl = useController({ name: 'difficultyLevel', control });
  const visibilityCtrl = useController({ name: 'visibility', control });
  const accessTierCtrl = useController({ name: 'accessTier', control });
  const gatingModeCtrl = useController({ name: 'gatingMode', control });

  // Gating is a course-only student-unlock policy; only shown when editing a course.
  const showGatingMode = props.mode === 'edit' && container?.containerType === 'course';

  function onSubmit(data: ContainerFormValues) {
    startTransition(async () => {
      if (props.mode === 'create') {
        const result = await createContainerAction(data);
        if (!result.ok) {
          toast.error(tErrors(result.error));
          return;
        }
        await queryClient.invalidateQueries({ queryKey: authoringKeys.containers() });
        toast.success(t('form.createSuccess'));
        router.push(wsHref(workspaceId, `content/${result.value.id}`));
        return;
      }

      const result = await updateContainerAction(container!.id, data);
      if (!result.ok) {
        toast.error(tErrors(result.error));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: authoringKeys.containers() });
      router.refresh();
      toast.success(t('form.saveSuccess'));
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="max-w-2xl space-y-5">
      {/* Title */}
      <Field label={t('fields.title')} htmlFor="title" error={errors.title?.message} required>
        <Input
          id="title"
          placeholder={t('form.titlePlaceholder')}
          hasError={!!errors.title}
          disabled={isPending}
          {...register('title')}
        />
      </Field>

      {/* Description */}
      <Field
        label={t('fields.description')}
        htmlFor="description"
        error={errors.description?.message}
      >
        <Textarea
          id="description"
          rows={3}
          placeholder={t('form.descriptionPlaceholder')}
          hasError={!!errors.description}
          disabled={isPending}
          {...register('description', {
            setValueAs: (v: string) => (v === '' ? undefined : v),
          })}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        {/* Type — immutable after creation */}
        <Field
          label={t('fields.type')}
          htmlFor="type"
          error={errors.containerType?.message}
          required
        >
          <Select
            value={typeCtrl.field.value}
            onValueChange={typeCtrl.field.onChange}
            disabled={isPending || props.mode === 'edit'}
          >
            <SelectTrigger id="type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {containerTypes.map((ct) => (
                <SelectItem key={ct} value={ct}>
                  {t(`types.${ct}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {/* Level */}
        <Field
          label={t('fields.level')}
          htmlFor="level"
          error={errors.difficultyLevel?.message}
          required
        >
          <Select
            value={levelCtrl.field.value}
            onValueChange={levelCtrl.field.onChange}
            disabled={isPending}
          >
            <SelectTrigger id="level" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {difficultyLevels.map((l) => (
                <SelectItem key={l} value={l}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      {/* Target language */}
      <Field
        label={t('fields.targetLanguage')}
        htmlFor="targetLanguage"
        error={errors.targetLanguage?.message}
        required
      >
        <Select
          value={languageCtrl.field.value ?? ''}
          onValueChange={languageCtrl.field.onChange}
          disabled={isPending}
        >
          <SelectTrigger id="targetLanguage" className="w-full">
            <SelectValue placeholder={t('form.targetLanguagePlaceholder')} />
          </SelectTrigger>
          <SelectContent>
            {languageOptions.map((option) => (
              <SelectItem key={option.code} value={option.code}>
                {option.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      {/* Language of explanations — a course's default for instructions and remarks (plan 100) */}
      {(props.mode === 'create' || container?.containerType === 'course') && (
        <BaseLanguageField
          id="baseLanguage"
          value={baseLanguageCtrl.field.value}
          onChange={baseLanguageCtrl.field.onChange}
          disabled={isPending}
          error={errors.baseLanguage?.message}
        />
      )}

      {/* Slug — read-only, generated by the backend on first publish */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="slug" className="text-sm font-medium text-(--ssz-text-primary)">
          {t('fields.slug')}
        </label>
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm text-muted-foreground">{container?.slug ?? '—'}</span>
          <Badge variant="muted" className="text-[10px]">
            {t('fields.slugFrozen')}
          </Badge>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {/* Visibility */}
        <Field
          label={t('fields.visibility')}
          htmlFor="visibility"
          error={errors.visibility?.message}
          hint={t('fields.visibilityHint')}
          required
        >
          <Select
            value={visibilityCtrl.field.value}
            onValueChange={visibilityCtrl.field.onChange}
            disabled={isPending}
          >
            <SelectTrigger id="visibility" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {visibilities.map((v) => (
                <SelectItem key={v} value={v}>
                  {t(`visibility.${v}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {/* Access tier */}
        <Field
          label={t('fields.accessTier')}
          htmlFor="accessTier"
          error={errors.accessTier?.message}
          hint={t('fields.accessTierHint')}
          required
        >
          <Select
            value={accessTierCtrl.field.value}
            onValueChange={accessTierCtrl.field.onChange}
            disabled={isPending}
          >
            <SelectTrigger id="accessTier" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {accessTiers.map((tier) => (
                <SelectItem key={tier} value={tier}>
                  {t(`accessTier.${tier}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      {/* Gating mode — course-only student unlock policy */}
      {showGatingMode && (
        <Field
          label={t('fields.gatingMode')}
          htmlFor="gatingMode"
          error={errors.gatingMode?.message}
          hint={t('fields.gatingModeHint')}
        >
          <Select
            value={gatingModeCtrl.field.value ?? 'open'}
            onValueChange={gatingModeCtrl.field.onChange}
            disabled={isPending}
          >
            <SelectTrigger id="gatingMode" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {gatingModes.map((gm) => (
                <SelectItem key={gm} value={gm}>
                  {t(`gatingMode.${gm}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      {/* Maintenance status — course-only, saved on its own (plan 90, phase 5) */}
      {showGatingMode && container && (
        <MaintenanceStatusField containerId={container.id} initial={container.maintenanceStatus} />
      )}

      <Button type="submit" loading={isPending}>
        {props.mode === 'create' ? t('form.create') : t('form.save')}
      </Button>
    </form>
  );
}
