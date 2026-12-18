import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ImageIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

import { PRODUCT_SHOTS, SHOT_SIZE, type ProductShotId } from '../product-shots';

/**
 * A real product screen with its one-line caption (spec 20 §3.3, brief «Product screens»): framed
 * plainly — a thin border and a soft shadow, no browser chrome, phones upright. Light and dark files
 * swap with the theme. Until the screen is shot, a placeholder of the same proportions stands in.
 * Below the first screen pictures load lazily; the hero's passes `priority`.
 */
export function ProductShot({
  shot,
  caption,
  priority = false,
  className,
}: {
  shot: ProductShotId;
  /** What the learner sees on it — also the picture's text alternative. */
  caption: string;
  priority?: boolean;
  className?: string;
}) {
  const t = useTranslations('Marketing.blocks');
  const { frame, files } = PRODUCT_SHOTS[shot];
  const size = SHOT_SIZE[frame];
  const frameClass = cn(
    'overflow-hidden border border-border bg-surface shadow-(--ssz-shadow-md)',
    frame === 'phone' ? 'rounded-[1.75rem]' : 'rounded-2xl',
  );

  return (
    <figure
      className={cn('mx-auto w-full', frame === 'phone' ? 'max-w-[280px]' : 'max-w-3xl', className)}
    >
      {files ? (
        <div className={frameClass}>
          {(['light', 'dark'] as const).map((theme) => (
            <Image
              key={theme}
              src={files[theme]}
              alt={caption}
              width={size.width}
              height={size.height}
              priority={priority}
              sizes={frame === 'phone' ? '280px' : '(min-width: 768px) 768px, 100vw'}
              className={cn(
                'h-auto w-full',
                theme === 'light' ? 'dark:hidden' : 'hidden dark:block',
              )}
            />
          ))}
        </div>
      ) : (
        <div
          role="img"
          aria-label={caption}
          data-shot-placeholder={shot}
          style={{ aspectRatio: `${size.width} / ${size.height}` }}
          className={cn(
            frameClass,
            'flex flex-col items-center justify-center gap-2 border-dashed p-6 text-center text-(--ssz-text-muted)',
          )}
        >
          <ImageIcon aria-hidden className="size-6" />
          <span className="text-xs">{t('shotPending')}</span>
        </div>
      )}
      <figcaption className="mt-3 text-center text-sm text-(--ssz-text-secondary)">
        {caption}
      </figcaption>
    </figure>
  );
}
