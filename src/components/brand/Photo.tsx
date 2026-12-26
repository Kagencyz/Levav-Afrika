import type { Picture } from '@/assets/people';
import { cn } from '@/lib/utils';

/** A picture that fills its frame. The frame sets the shape, so nothing moves while it loads. */
export function Photo({ picture, sizes, eager = false, className }: { picture: Picture; sizes: string; eager?: boolean; className?: string }) {
  return (
    <img
      src={picture.src}
      srcSet={picture.srcSet}
      sizes={picture.srcSet ? sizes : undefined}
      alt={picture.alt}
      width={picture.width}
      height={picture.height}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={eager ? 'high' : 'auto'}
      style={{ objectPosition: picture.focus ?? '50% 50%' }}
      className={cn('h-full w-full object-cover', className)}
    />
  );
}
