import { useState } from 'react';

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('');

const SIZES = {
  md: 'h-14 w-14 text-lg',
  lg: 'h-20 w-20 text-2xl',
  xl: 'h-28 w-28 text-3xl',
} as const;

/**
 * A person's photo, or their initials. The initials are always drawn underneath, so the card
 * reads the same on a slow connection or if the photo fails to load (AFR-002). The image is
 * decorative here: the person's name sits next to it.
 */
export function PersonPhoto({ name, photoUrl, size = 'md' }: { name: string; photoUrl?: string | null; size?: keyof typeof SIZES }) {
  const [failed, setFailed] = useState(false);
  return (
    <span aria-hidden="true" className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#A8541F] font-display text-white ${SIZES[size]}`}>
      {initialsOf(name)}
      {photoUrl && !failed && (
        <img
          src={photoUrl}
          alt=""
          width={320}
          height={320}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </span>
  );
}
