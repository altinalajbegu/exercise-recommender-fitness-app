'use client';

import { MotionConfig } from 'motion/react';

/**
 * Global motion settings. `reducedMotion="user"` makes every framer-motion
 * animation automatically respect the OS "Reduce Motion" accessibility
 * setting (Apple HIG) — transforms/opacity are collapsed for those users
 * while everyone else gets the full tactile feel.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 500, damping: 34 }}>
      {children}
    </MotionConfig>
  );
}
