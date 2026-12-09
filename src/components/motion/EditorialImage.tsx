import { useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { t } from '@/copy';
import { cn } from '@/lib/utils';
import { unsplashSrc, unsplashSrcSet, type EditorialPhoto } from '@/content/imagery';

const EASE = [0.22, 1, 0.36, 1] as const;

// Fine film grain as an inline SVG (no request, ~300 bytes).
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")";

/**
 * Editorial photograph: a single warm grade so mixed sources read as one
 * set, film grain, a mask reveal on first view and gentle parallax. Lazy and
 * responsive. If the image fails, the whole figure removes itself; no
 * surface depends on media loading (AFR-002).
 */
export function EditorialImage({
  photo,
  ratio = '4 / 5',
  sizes = '(min-width: 1024px) 40vw, 90vw',
  caption,
  className,
  eager = false,
  parallax = true,
}: {
  photo: EditorialPhoto;
  ratio?: string;
  sizes?: string;
  caption?: string;
  className?: string;
  eager?: boolean;
  parallax?: boolean;
}) {
  const reduced = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: frame, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['-6%', '6%']);

  if (failed) return null;

  const img = (
    <img
      src={unsplashSrc(photo.id, 800)}
      srcSet={unsplashSrcSet(photo.id)}
      sizes={sizes}
      alt={photo.alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover [filter:saturate(0.9)_contrast(1.05)_sepia(0.07)]"
    />
  );

  return (
    <figure className={cn('m-0', className)}>
      <div ref={frame} className="relative overflow-hidden bg-ink/[0.06]" style={{ aspectRatio: ratio }}>
        {reduced ? (
          img
        ) : (
          <motion.div
            className="absolute inset-[-7%]"
            style={parallax ? { y } : undefined}
          >
            <motion.div
              className="h-full w-full"
              initial={{ clipPath: 'inset(100% 0% 0% 0%)', scale: 1.12 }}
              whileInView={{ clipPath: 'inset(0% 0% 0% 0%)', scale: 1 }}
              viewport={{ once: true, margin: '0px 0px -8% 0px' }}
              transition={{ duration: 1.3, ease: EASE }}
            >
              {img}
            </motion.div>
          </motion.div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.12] mix-blend-multiply"
          style={{ backgroundImage: GRAIN }}
        />
      </div>
      <figcaption className="label-mono mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[0.65rem] text-ink-muted">
        {caption && <span>{caption}</span>}
        <span>{t('landing.photo.credit', { name: photo.photographer })}</span>
      </figcaption>
    </figure>
  );
}
