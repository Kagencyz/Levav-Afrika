import { m as motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

const EASE = [0.22, 1, 0.36, 1] as const;

/** Content settles into place as it enters the viewport, once. */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 24,
  trigger = 'inView',
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  trigger?: 'mount' | 'inView';
}) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;
  const shown = { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.9, ease: EASE, delay } };
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y, filter: 'blur(4px)' }}
      {...(trigger === 'mount'
        ? { animate: shown }
        : { whileInView: shown, viewport: { once: true, margin: '0px 0px -10% 0px' } })}
    >
      {children}
    </motion.div>
  );
}

/** A list whose items settle in one after another. */
export function RevealList({ children, className, as = 'ul' }: { children: ReactNode; className?: string; as?: 'ul' | 'ol' }) {
  const reduced = useReducedMotion();
  const Tag = as === 'ol' ? motion.ol : motion.ul;
  if (reduced) return as === 'ol' ? <ol className={className}>{children}</ol> : <ul className={className}>{children}</ul>;
  return (
    <Tag
      className={className}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      variants={{ hidden: {}, shown: { transition: { staggerChildren: 0.07 } } }}
    >
      {children}
    </Tag>
  );
}

export function RevealItem({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  if (reduced) return <li className={className}>{children}</li>;
  return (
    <motion.li
      className={className}
      variants={{
        hidden: { opacity: 0, y: 18 },
        shown: { opacity: 1, y: 0, transition: { duration: 0.8, ease: EASE } },
      }}
    >
      {children}
    </motion.li>
  );
}
