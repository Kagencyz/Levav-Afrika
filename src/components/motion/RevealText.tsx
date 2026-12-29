import { useState, type ElementType } from 'react';
import { m as motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Liquid headline: each word rises through its own mask and resolves from a
 * soft blur, staggered. Optional `sheen` sends one band of copper light across
 * the settled headline, then the text returns to solid ink. Screen readers get
 * the whole sentence once; the word pieces are hidden from them.
 */
export function RevealText({
  text,
  as: Tag = 'h2',
  className,
  delay = 0,
  trigger = 'inView',
  sheen = false,
  id,
}: {
  text: string;
  as?: ElementType;
  className?: string;
  delay?: number;
  trigger?: 'mount' | 'inView';
  sheen?: boolean;
  id?: string;
}) {
  const reduced = useReducedMotion();
  const [shining, setShining] = useState(false);
  const words = text.split(' ');

  if (reduced) {
    return <Tag id={id} className={className}>{text}</Tag>;
  }

  const animateProps = trigger === 'mount'
    ? { animate: 'shown' }
    : { whileInView: 'shown', viewport: { once: true, margin: '0px 0px -12% 0px' } };

  return (
    <Tag
      id={id}
      aria-label={text}
      className={className}
    >
      <motion.span
        aria-hidden="true"
        className="inline"
        initial="hidden"
        {...animateProps}
        variants={{ hidden: {}, shown: { transition: { staggerChildren: 0.055, delayChildren: delay } } }}
        onAnimationComplete={(definition) => {
          if (sheen && definition === 'shown') setShining(true);
        }}
      >
        {words.map((word, index) => (
          <span key={`${word}-${index}`} className="inline-block overflow-hidden pb-[0.12em] -mb-[0.12em] align-top">
            <motion.span
              className={cn('inline-block', shining && 'text-sheen')}
              style={shining ? { animationDelay: `${index * 80}ms` } : undefined}
              onAnimationEnd={index === words.length - 1 ? () => setShining(false) : undefined}
              variants={{
                hidden: { y: '105%', rotate: 3, filter: 'blur(6px)', opacity: 0 },
                shown: { y: '0%', rotate: 0, filter: 'blur(0px)', opacity: 1, transition: { duration: 0.95, ease: EASE }, transitionEnd: { filter: 'none', transform: 'none' } },
              }}
            >
              {word}
            </motion.span>
            {index < words.length - 1 && ' '}
          </span>
        ))}
      </motion.span>
    </Tag>
  );
}
