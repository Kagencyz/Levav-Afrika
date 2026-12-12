import type { ReactNode } from 'react';
import type { PersonPhoto } from '@/assets/people';

/* Arch-framed photographs over copper and malachite colour blocks. The arch
   echoes the rounded corner of the Levav mark; the blocks carry the brand's
   two colours, so the warmth comes from people and colour, not effects.
   Fixed aspect ratios mean nothing shifts while photos load on a slow
   connection, and the page reads fully without them (AFR-002). */

/** A true semicircular top for a frame of the given width ÷ height. */
function archRadius(ratio: number) {
  const v = `${(ratio / 2) * 100}%`;
  return { borderRadius: `50% 50% 1.25rem 1.25rem / ${v} ${v} 1.25rem 1.25rem` };
}

function Arch({ photo, eager, sizes, ratio, className }: { photo: PersonPhoto; eager: boolean; sizes: string; ratio: number; className: string }) {
  return (
    <div style={{ ...archRadius(ratio), aspectRatio: String(ratio) }} className={`relative overflow-hidden bg-[#E7DCCD] ${className}`}>
      <img
        src={photo.small}
        srcSet={photo.large === photo.small ? undefined : `${photo.small} 640w, ${photo.large} ${photo.largeWidth}w`}
        sizes={sizes}
        alt={photo.alt}
        width={640}
        height={800}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={eager ? 'high' : 'auto'}
        style={{ objectPosition: photo.focus ?? '50% 30%' }}
        className="absolute inset-0 h-full w-full object-cover"
      />
    </div>
  );
}

/** Laptop and up: one tall arch beside two shorter ones. */
export function PeopleMosaic({ photos, children }: { photos: PersonPhoto[]; children?: ReactNode }) {
  const [first, second, third] = photos;
  if (!first || !second || !third) return null;
  return (
    <div className="relative mx-auto w-full max-w-[540px] py-6">
      <div aria-hidden="true" className="absolute left-0 top-[8%] aspect-square w-[44%] rounded-full bg-malachite" />
      <div aria-hidden="true" className="absolute -bottom-2 right-0 aspect-square w-[32%] rounded-full bg-copper" />
      <div className="relative grid grid-cols-2 items-center gap-4 px-4">
        <Arch photo={first} eager sizes="(min-width: 1024px) 250px, 22vw" ratio={3 / 5} className="row-span-2" />
        <Arch photo={second} eager sizes="(min-width: 1024px) 250px, 18vw" ratio={4 / 5} className="" />
        <Arch photo={third} eager={false} sizes="(min-width: 1024px) 250px, 18vw" ratio={4 / 5} className="" />
      </div>
      {children}
    </div>
  );
}

/** Phones and tablets: three arches in a row, short enough to keep search in view. */
/** `sizes` must describe the rendered width, or high-density screens fetch the
    1280 file for a 150 px arch. */
export function PeopleStrip({ photos, priority = true, sizes = '33vw' }: { photos: PersonPhoto[]; priority?: boolean; sizes?: string }) {
  const trio = photos.slice(0, 3);
  if (trio.length < 3) return null;
  return (
    <div className="relative">
      <div aria-hidden="true" className="absolute -left-5 bottom-3 aspect-square w-[34%] rounded-full bg-malachite sm:-left-8" />
      <div aria-hidden="true" className="absolute -right-5 top-0 aspect-square w-[26%] rounded-full bg-copper sm:-right-8" />
      <div className="relative grid grid-cols-3 items-end gap-2.5 sm:gap-4">
        {trio.map((photo, index) => (
          <Arch
            key={photo.small}
            photo={photo}
            eager={priority && index === 0}
            sizes={sizes}
            ratio={index === 1 ? 3 / 4.4 : 3 / 4}
            className=""
          />
        ))}
      </div>
    </div>
  );
}
