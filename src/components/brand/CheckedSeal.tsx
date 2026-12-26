import { useId } from 'react';
import { cn } from '@/lib/utils';

const point = (radius: number, angle: number) => `${(50 + radius * Math.cos(angle)).toFixed(2)} ${(50 + radius * Math.sin(angle)).toFixed(2)}`;

/** A soft rosette edge, like the rim of a struck medal. */
const RIM = (() => {
  const lobes = 20;
  const step = (2 * Math.PI) / lobes;
  let path = `M${point(44, -step / 2)}`;
  for (let i = 0; i < lobes; i += 1) path += `Q${point(51.5, i * step)} ${point(44, (i + 0.5) * step)}`;
  return `${path}Z`;
})();

/** Fine engraved lines, as on a banknote. Drawn once and turned. */
const ENGRAVING = Array.from({ length: 24 }, (_, i) => i * 7.5);

/**
 * The Levav mark for a profile that has been checked: a struck copper medal with a malachite face.
 * The tick and the words carry the meaning, never the colour alone (AFR-010). At small sizes the
 * engraving is left out, because it would only blur.
 */
export function CheckedSeal({ size = 24, className }: { size?: number; className?: string }) {
  const id = useId();
  const fine = size >= 44;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" focusable="false" className={cn('shrink-0', className)}>
      <defs>
        <linearGradient id={`${id}rim`} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#F3C59E" />
          <stop offset="0.28" stopColor="#C8713A" />
          <stop offset="0.52" stopColor="#8A4316" />
          <stop offset="0.74" stopColor="#D98A50" />
          <stop offset="1" stopColor="#7A3A12" />
        </linearGradient>
        <linearGradient id={`${id}ring`} x1="0.9" y1="0" x2="0.1" y2="1">
          <stop offset="0" stopColor="#FBE3CD" />
          <stop offset="0.5" stopColor="#B05C26" />
          <stop offset="1" stopColor="#F0B98C" />
        </linearGradient>
        <radialGradient id={`${id}face`} cx="0.36" cy="0.28" r="0.85">
          <stop offset="0" stopColor="#17806A" />
          <stop offset="0.6" stopColor="#0E5A47" />
          <stop offset="1" stopColor="#083B2F" />
        </radialGradient>
      </defs>
      <path d={RIM} fill={`url(#${id}rim)`} />
      <circle cx="50" cy="50" r="38" fill={`url(#${id}ring)`} />
      <circle cx="50" cy="50" r="35.5" fill={`url(#${id}face)`} />
      {fine && (
        <g fill="none" stroke="#F3C59E" strokeOpacity="0.3" strokeWidth="0.45">
          {ENGRAVING.map((turn) => <ellipse key={turn} cx="50" cy="50" rx="33.5" ry="23" transform={`rotate(${turn} 50 50)`} />)}
        </g>
      )}
      <path d="M33.5 51.5 45 63 67.5 38.5" fill="none" stroke="#FFFFFF" strokeWidth={fine ? 7 : 9} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
